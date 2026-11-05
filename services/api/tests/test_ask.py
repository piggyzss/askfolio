"""问答接口测试。LLM 用假实现：不联网、不花钱、每次结果一样。

这正是网关层的回报：业务代码只认 LLMGateway 协议，测试里换一个实现就行，
不需要 mock 任何 HTTP 请求。
"""

import json
from datetime import timedelta

import pytest
from app.errors import ErrorCode, LLMRequestError, LLMUnavailableError
from app.llm import ChatMessage
from app.services import worker
from app.services.ask import SYSTEM_PROMPT
from tests.conftest import ALICE, BOB, FakeLLM, as_user, make_kb, upload


def parse_sse(body: str) -> list[tuple[str, dict[str, object]]]:
    events = []
    for block in body.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        events.append((lines["event"], json.loads(lines["data"])))
    return events


async def make_ready_kb(client, db, user: str = ALICE) -> str:
    """有一份处理完成的文档，可以提问。"""
    kb_id = await make_kb(client, user=user)
    await upload(client, kb_id, "notes.md", b"# notes", user=user)
    assert await worker.run_once(db, worker_id="w1", lease=timedelta(seconds=60))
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
    assert events[:3] == [("delta", {"text": t}) for t in ["Hel", "lo", "!"]]
    assert events[3] == (
        "done",
        {"stop_reason": "end_turn", "model": "fake-model", "input_tokens": 12, "output_tokens": 3},
    )
    # 业务层把问题原样作为 user 消息、用固定的系统提示词
    assert fake.calls == [(SYSTEM_PROMPT, [ChatMessage("user", "hi?")])]


async def test_other_users_kb_is_404_and_llm_not_called(client, db, use_llm):
    fake = use_llm(FakeLLM(["x"]))
    kb_id = await make_ready_kb(client, db, ALICE)

    r = await ask(client, kb_id, user=BOB)

    assert r.status_code == 404
    assert r.json()["error"]["code"] == ErrorCode.KB_NOT_FOUND
    # 越权请求在花钱之前就被拦下
    assert fake.calls == []


async def test_empty_question_is_422(client, db, use_llm):
    use_llm(FakeLLM(["x"]))
    kb_id = await make_ready_kb(client, db)

    r = await ask(client, kb_id, "")

    assert r.status_code == 422
    error = r.json()["error"]
    assert error["code"] == ErrorCode.VALIDATION_FAILED
    assert [f["loc"] for f in error["details"]["fields"]] == [["body", "question"]]


async def test_kb_without_documents_is_409_and_llm_not_called(client, use_llm):
    fake = use_llm(FakeLLM(["x"]))
    kb_id = await make_kb(client)

    r = await ask(client, kb_id)

    assert r.status_code == 409
    assert r.json()["error"] == {
        "code": ErrorCode.KB_HAS_NO_DOCUMENTS,
        "message": f"knowledge base {kb_id} has no documents",
        "retryable": False,
        "details": {},
    }
    assert fake.calls == []


async def test_kb_with_only_unfinished_documents_is_409_retryable(client, use_llm):
    use_llm(FakeLLM(["x"]))
    kb_id = await make_kb(client)
    await upload(client, kb_id, "a.md", b"# a")  # 没跑 worker，还在 pending

    r = await ask(client, kb_id)

    assert r.status_code == 409
    error = r.json()["error"]
    assert error["code"] == ErrorCode.KB_NOT_READY
    assert error["retryable"] is True
    assert error["details"] == {"counts": {"pending": 1}}


async def test_kb_with_only_failed_documents_is_409_not_retryable(client, db, use_llm):
    use_llm(FakeLLM(["x"]))
    kb_id = await make_kb(client)
    await upload(client, kb_id, "gbk.txt", "中文".encode("gbk"))  # 不是 UTF-8，处理必然失败
    await worker.run_once(db, worker_id="w1", lease=timedelta(seconds=60))

    r = await ask(client, kb_id)

    error = r.json()["error"]
    assert error["code"] == ErrorCode.KB_NOT_READY
    # 全部失败了：等多久都一样，要去重试文档
    assert error["retryable"] is False
    assert error["details"] == {"counts": {"failed": 1}}


async def test_not_configured_is_503(client, db, monkeypatch):
    from app.config import get_settings

    monkeypatch.delenv("ASKFOLIO_ANTHROPIC_API_KEY", raising=False)
    get_settings.cache_clear()
    kb_id = await make_ready_kb(client, db)

    r = await ask(client, kb_id)

    assert r.status_code == 503
    error = r.json()["error"]
    # 和「暂时不可用」状态码一样，靠错误码区分：这个等多久都不会好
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

    # 第一块都没拿到就失败：还来得及返回正常的错误状态码，而不是 200 + error 事件
    assert r.status_code == status
    assert r.json()["error"]["code"] == code
    assert r.json()["error"]["retryable"] is retryable
    assert fake.closed


async def test_failure_mid_stream_becomes_error_event(client, db, use_llm):
    fake = use_llm(FakeLLM(["a", "b", "c"], fail_at=2))
    kb_id = await make_ready_kb(client, db)

    r = await ask(client, kb_id)

    # 已经发出 200 和两段文字了，错误只能放进流里；形状和普通错误响应里的 error 一样
    assert r.status_code == 200
    events = parse_sse(r.text)
    assert events == [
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
