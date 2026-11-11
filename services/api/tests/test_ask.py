"""问答接口测试. LLM 用假实现: 不联网, 不花钱, 每次结果一样.

这正是网关层的回报: 业务代码只认 LLMGateway 协议, 测试里换一个实现就行,
不需要 mock 任何 HTTP 请求.
"""

import json

import pytest
from app.errors import ErrorCode, LLMRequestError, LLMUnavailableError
from app.models import AnswerPreferences
from app.services.ask import build_system_prompt
from tests.conftest import ALICE, BOB, FakeLLM, as_user, make_kb, run_worker, upload


def parse_sse(body: str) -> list[tuple[str, dict[str, object]]]:
    events = []
    for block in body.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        events.append((lines["event"], json.loads(lines["data"])))
    return events


async def make_ready_kb(client, db, user: str = ALICE) -> str:
    """有一份处理完成的文档, 可以提问."""
    kb_id = await make_kb(client, user=user)
    await upload(client, kb_id, "notes.md", b"# notes", user=user)
    assert await run_worker(db)
    return kb_id


async def ask(client, kb_id: str, question: str = "hi", user: str = ALICE):
    return await client.post(
        f"/knowledge-bases/{kb_id}/ask", json={"question": question}, headers=as_user(user)
    )


async def test_streams_deltas_then_done(client, db, use_llm):
    fake = use_llm(FakeLLM(["Hel", "lo", "!"]))
    kb_id = await make_ready_kb(client, db)

    r = await ask(client, kb_id, "hi?")

    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/event-stream")
    events = parse_sse(r.text)
    # 第一个事件是来源; 测试里没有 embedding (见 conftest), 检索不到任何段落
    assert events[0] == ("sources", {"items": []})
    assert events[1:4] == [("delta", {"text": t}) for t in ["Hel", "lo", "!"]]
    assert events[4] == (
        "done",
        {"stop_reason": "end_turn", "model": "fake-model", "input_tokens": 12, "output_tokens": 3},
    )
    # 系统提示词 = 固定部分 + 默认的回答偏好; user 消息 = 检索到的段落 (这里没有) + 问题
    [(system, messages)] = fake.calls
    assert system == build_system_prompt(AnswerPreferences())
    assert messages[0].role == "user" and messages[0].content.endswith("Question: hi?")


async def test_other_users_kb_is_404_and_llm_not_called(client, db, use_llm):
    fake = use_llm(FakeLLM(["x"]))
    kb_id = await make_ready_kb(client, db, ALICE)

    r = await ask(client, kb_id, user=BOB)

    assert r.status_code == 404
    assert r.json()["code"] == ErrorCode.KB_NOT_FOUND
    # 越权请求在花钱之前就被拦下
    assert fake.calls == []


async def test_empty_question_is_422(client, db, use_llm):
    use_llm(FakeLLM(["x"]))
    kb_id = await make_ready_kb(client, db)

    r = await ask(client, kb_id, "")

    assert r.status_code == 422
    error = r.json()
    assert error["code"] == ErrorCode.VALIDATION_FAILED
    assert [f["loc"] for f in error["details"]["fields"]] == [["body", "question"]]


async def test_kb_without_documents_is_409_and_llm_not_called(client, use_llm):
    fake = use_llm(FakeLLM(["x"]))
    kb_id = await make_kb(client)

    r = await ask(client, kb_id)

    assert r.status_code == 409
    # 失败响应: 和成功同一个外壳, data 是 null, 多出 retryable 和 details
    assert r.json() == {
        "code": ErrorCode.KB_HAS_NO_DOCUMENTS,
        "message": f"knowledge base {kb_id} has no documents",
        "data": None,
        "retryable": False,
        "details": {},
    }
    assert fake.calls == []


async def test_kb_with_only_unfinished_documents_is_409_retryable(client, use_llm):
    use_llm(FakeLLM(["x"]))
    kb_id = await make_kb(client)
    await upload(client, kb_id, "a.md", b"# a")  # 没跑 worker, 还在 pending

    r = await ask(client, kb_id)

    assert r.status_code == 409
    error = r.json()
    assert error["code"] == ErrorCode.KB_NOT_READY
    assert error["retryable"] is True
    assert error["details"] == {"counts": {"pending": 1}}


async def test_kb_with_only_failed_documents_is_409_not_retryable(client, db, use_llm):
    use_llm(FakeLLM(["x"]))
    kb_id = await make_kb(client)
    await upload(client, kb_id, "gbk.txt", "中文".encode("gbk"))  # 不是 UTF-8, 处理必然失败
    await run_worker(db)

    r = await ask(client, kb_id)

    error = r.json()
    assert error["code"] == ErrorCode.KB_NOT_READY
    # 全部失败了: 等多久都一样, 要去重试文档
    assert error["retryable"] is False
    assert error["details"] == {"counts": {"failed": 1}}


async def test_not_configured_is_503(client, db, monkeypatch):
    from app.config import get_settings

    monkeypatch.delenv("ASKFOLIO_ANTHROPIC_API_KEY", raising=False)
    get_settings.cache_clear()
    kb_id = await make_ready_kb(client, db)

    r = await ask(client, kb_id)

    assert r.status_code == 503
    error = r.json()
    # 和 "暂时不可用" 状态码一样, 靠错误码区分: 这个等多久都不会好
    assert error["code"] == ErrorCode.LLM_NOT_CONFIGURED
    assert error["retryable"] is False


@pytest.mark.parametrize(
    ("error", "status", "code", "retryable"),
    [
        (LLMUnavailableError("busy"), 503, ErrorCode.LLM_UNAVAILABLE, True),
        (LLMRequestError("bad key"), 502, ErrorCode.LLM_REQUEST_REJECTED, False),
    ],
)
async def test_failure_before_first_chunk_is_a_real_status_code(
    client, db, use_llm, error, status, code, retryable
):
    fake = use_llm(FakeLLM(["a", "b"], fail_at=0, error=error))
    kb_id = await make_ready_kb(client, db)

    r = await ask(client, kb_id)

    # 第一块都没拿到就失败: 还来得及返回正常的错误状态码, 而不是 200 + error 事件
    assert r.status_code == status
    assert r.json()["code"] == code
    assert r.json()["retryable"] is retryable
    assert fake.closed


async def test_failure_mid_stream_becomes_error_event(client, db, use_llm):
    fake = use_llm(FakeLLM(["a", "b", "c"], fail_at=2))
    kb_id = await make_ready_kb(client, db)

    r = await ask(client, kb_id)

    # 已经发出 200 和两段文字了, 错误只能放进流里; 形状和普通错误响应里的 error 一样
    assert r.status_code == 200
    events = parse_sse(r.text)
    assert events == [
        ("sources", {"items": []}),
        ("delta", {"text": "a"}),
        ("delta", {"text": "b"}),
        (
            "error",
            {
                "code": ErrorCode.LLM_UNAVAILABLE,
                "message": "LLM is busy (HTTP 529)",
                "retryable": True,
                "details": {},
            },
        ),
    ]
    assert fake.closed


def test_stream_pace_reports_the_longest_gap(monkeypatch):
    """出字节奏的统计: 首字时间, 块数, 最长停顿和它停在第几个字 (排查 "回答卡住又突然吐很快" 用)."""
    from app.services import stream_pace as pace_module

    clock = iter([0.0, 1.0, 1.1, 4.1, 4.2])  # 开始, 第一块, 第二块, (停 3 秒) 第三块, 第四块
    monkeypatch.setattr(pace_module.time, "monotonic", lambda: next(clock))
    pace = pace_module.StreamPace()
    for text in ("ab", "cde", "fghij", "k"):
        pace.delta(text)
    summary = pace.summary()
    assert "ttft=1.00s" in summary
    assert "chunks=4 chars=11" in summary
    assert "max_gap=3.00s@5" in summary
