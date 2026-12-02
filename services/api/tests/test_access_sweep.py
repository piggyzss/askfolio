"""越权扫一遍 (docs/ideas/engineering/production-readiness.md 第三节第 1 条).

test_visibility.py 是手写的权限矩阵: 每个接口要有人记得补一行. 这里反过来, 从 OpenAPI 自动列出
**所有**接口, 所以以后新加的接口不用登记也会被扫到:

  1. 用户 A 建齐各种东西 (知识库, 文档, 一轮练习, 卷子, 编程题, 复习卡片, 报告, 记忆, 访问令牌)
  2. 用户 B 拿着 A 的 id 调每一个带路径参数的接口: 全部必须是 404 (和 "不存在" 一模一样,
     不泄露 "这个 id 是真的"), 而且 A 的东西一样都没少、没被改
  3. A 自己拿同样的 id 调读接口: 200 (对照组 - 证明上面的 404 不是因为 id 是假的)
  4. 不带身份调每一个业务接口: 全部 401
  5. 请求体里带 id 的地方 (开一轮练哪份文档, 出卷用哪份样卷...): B 在自己的知识库里填 A 的 id, 也不能得逞

新接口让这个测试失败时, 按提示做:
  - 路径里有新的参数名     → 在 a_ids 里放一个 A 的真 id
  - 需要请求体 (返回了 422) → 在 BODIES 里补一个合法的请求体
  - 确实不需要归属检查      → 写进 ALLOWLIST, 写清楚为什么
"""

from datetime import UTC, datetime
from typing import Any

import pytest
from app.core.config import get_settings
from app.core.errors import ErrorCode
from app.main import app
from app.modules.learn.graph import checkpoint
from app.modules.learn.review import service as review_service
from app.modules.memory import repository as memory_repo
from pydantic import SecretStr
from tests.conftest import as_user, make_kb, run_worker, upload
from tests.learn_fakes import open_saver

# A 用开发环境的演示用户: 练习、出卷、编程题都用演示版 (不调模型), 才建得出真的轮次 / 卷子 / 编程题
A, B = "github:e2e-user", "github:2"

DOC = (
    b"# Intro\n\nPython lists are ordered.\n\n```python\ndef add(a, b):\n    return a + b\n```\n\n"
    + b"Dicts map keys to values. " * 20
)

# 不需要 (或者不按 "谁的" 来) 做归属检查的接口. 每一条都要写原因
ALLOWLIST: dict[tuple[str, str], str] = {
    ("POST", "/shares/{token}/join"): "token 本身就是凭证 (分享链接), 拿到链接的人本来就该能加入",
    (
        "DELETE",
        "/knowledge-bases/{kb_id}/share/me",
    ): "只把自己从读者里移除; 对任何 id 都回 204, 不读不改别人的东西",
    (
        "DELETE",
        "/me/sign-in-methods/{provider}",
    ): "provider 是登录方式的种类 (github / phone), 只作用于自己的账号",
    (
        "POST",
        "/qr/{qr_id}/scan",
    ): "二维码 id 是一次性随机凭证: 扫到的人 (App 已登录) 就是要登录网页的人",
    ("POST", "/qr/{qr_id}/approve"): "同上",
    # 公共知识库: 归平台, 不归任何用户; 谁都能看目录、添加 / 移除自己列表里的一项 (移除只动自己的记录).
    # 能不能用、各人的记录分开: tests/test_public_libraries.py
    ("GET", "/public-libraries/{kb_id}"): "公共知识库是公开目录里的一项, 不属于用户 (用户的知识库 id 在这里是 404)",
    ("PUT", "/public-libraries/{kb_id}/membership"): "同上: 只往自己的列表里加",
    ("DELETE", "/public-libraries/{kb_id}/membership"): "同上: 只动自己的列表和自己的记录",
    ("POST", "/qr/{qr_id}/reject"): "同上",
    (
        "GET",
        "/auth/qr/{qr_id}",
    ): "只给 Next.js (服务间密钥); 网页登录页轮询自己生成的二维码, 那时还没有用户",
}

# 不要身份的接口: 登录本身 (还不知道是谁), 健康检查, App 一打开就问的配置 (最低版本、功能开关; 不含任何用户数据)
PUBLIC_PREFIXES = ("/auth/", "/session/", "/health", "/app/config")

BLUEPRINT = {
    "title": "t",
    "minutes": 10,
    "parts": [{"title": "p", "kind": "choice", "count": 1, "points": 1}],
}

# 删除类接口: 对任何 id 都回 204 (删两次结果一样), 不区分 "不存在" 和 "不是你的", 所以也不泄露什么.
# 对它们只查 "A 的东西还在" (见测试最后几行)
IDEMPOTENT_DELETES = {
    ("DELETE", "/me/memories/{memory_id}"),
    ("DELETE", "/me/access-tokens/{token_id}"),
}

# 需要请求体的接口: 给一个合法的 (否则先被 422 挡下, 测不到归属检查). 路径参数照常替换
BODIES: dict[tuple[str, str], dict[str, Any]] = {
    ("PATCH", "/knowledge-bases/{kb_id}"): {"json": {"name": "hacked"}},
    # 网页导入: 先查知识库归属再抓取 (B 拿 A 的知识库 id 应该 404, 一个请求都不发出去)
    ("POST", "/knowledge-bases/{kb_id}/documents/web"): {"json": {"url": "https://example.org/page"}},
    ("POST", "/knowledge-bases/{kb_id}/documents"): {
        "files": {"file": ("x.md", b"# x", "application/octet-stream")}
    },
    ("POST", "/knowledge-bases/{kb_id}/documents/photos"): {
        "json": {"title": "x", "pages": [{"id": "0" * 24, "text": "x"}]}
    },
    ("POST", "/knowledge-bases/{kb_id}/photo-pages"): {
        "files": {"file": ("x.png", b"\x89PNG\r\n\x1a\n", "image/png")}
    },
    ("POST", "/knowledge-bases/{kb_id}/ask"): {"json": {"question": "hi"}},
    ("PUT", "/knowledge-bases/{kb_id}/learn/preference"): {"json": {"preference": "quick"}},
    ("POST", "/knowledge-bases/{kb_id}/learn/reports"): {"json": {}},
    ("POST", "/knowledge-bases/{kb_id}/learn/rounds"): {"json": {"preference": "quick"}},
    ("POST", "/learn/rounds/{round_id}/answer"): {"json": {"index": 0, "answer": "0"}},
    ("POST", "/learn/rounds/{round_id}/dictation"): {"json": {"text": "x"}},
    ("POST", "/knowledge-bases/{kb_id}/exams/blueprint"): {"json": {"sample_doc_id": "{doc_id}"}},
    ("POST", "/knowledge-bases/{kb_id}/exams"): {"json": {"blueprint": BLUEPRINT}},
    ("POST", "/exams/{exam_id}/submit"): {"json": {"answers": {}}},
    ("POST", "/review/cards/{card_id}"): {"json": {"rating": "good"}},
    ("POST", "/knowledge-bases/{kb_id}/coding"): {"json": {}},
    ("POST", "/coding/{exercise_id}/submit"): {"json": {"code": "x = 1"}},
    ("PATCH", "/me/memories/{memory_id}"): {"json": {"text": "hacked"}},
}

# A 自己调读接口时不是 200 的: 写明原因
OWNER_GET_SKIP = {
    "/documents/{doc_id}/photos/{page_no}": "A 的文档是 Markdown, 没有照片页 (404 本来就对)",
}


def _fill(template: str, ids: dict[str, str]) -> str:
    out = template
    for name, value in ids.items():
        out = out.replace("{" + name + "}", value)
    return out


def _operations() -> list[tuple[str, str]]:
    """OpenAPI 里登记的每一个接口 (方法, 路径模板). 新接口自动进来."""
    return [
        (method.upper(), path) for path, ops in app.openapi()["paths"].items() for method in ops
    ]


async def _request(
    client, method: str, template: str, ids: dict[str, str], headers: dict[str, str]
):
    body = BODIES.get((method, template), {})
    kwargs: dict[str, Any] = {"headers": headers}
    if "json" in body:
        kwargs["json"] = _fill_json(body["json"], ids)
    if "files" in body:
        kwargs["files"] = body["files"]
    return await client.request(method, _fill(template, ids), **kwargs)


def _fill_json(value: Any, ids: dict[str, str]) -> Any:
    if isinstance(value, str):
        return _fill(value, ids)
    if isinstance(value, dict):
        return {k: _fill_json(v, ids) for k, v in value.items()}
    if isinstance(value, list):
        return [_fill_json(v, ids) for v in value]
    return value


@pytest.fixture
def learn_saver():
    saver = open_saver()
    app.dependency_overrides[checkpoint.get_checkpointer] = lambda: saver
    yield saver
    app.dependency_overrides.pop(checkpoint.get_checkpointer, None)
    saver.client.close()


@pytest.fixture
def share_links_on(client, monkeypatch) -> None:
    # 分享链接默认关着 (config.share_links_enabled); 这里打开, 扫的是功能打开时的真实权限.
    # 拍照上传也要 "有平台的 Gemini key" 才进得去 (假 key: 归属检查在前, 不会真的调到)
    monkeypatch.setattr(get_settings(), "share_links_enabled", True)
    monkeypatch.setattr(get_settings(), "embedding_api_key", SecretStr("fake"))


async def _a_world(client, db) -> dict[str, str]:
    """A 的一整套东西, 返回 {路径参数名: A 的 id}."""
    h = as_user(A)
    kb = await make_kb(client, user=A)
    doc = (await upload(client, kb, "n.md", DOC, user=A)).json()["data"]["id"]
    assert await run_worker(db)
    learn = (await client.get(f"/knowledge-bases/{kb}/learn", headers=h)).json()["data"]
    section = learn["documents"][0]["sections"][0]["id"]

    r = await client.post(
        f"/knowledge-bases/{kb}/learn/rounds", json={"preference": "quick"}, headers=h
    )
    assert r.status_code == 201, r.text
    round_id = r.json()["data"]["id"]
    r = await client.post(f"/knowledge-bases/{kb}/exams", json={"blueprint": BLUEPRINT}, headers=h)
    assert r.status_code == 201, r.text
    exam = r.json()["data"]["id"]
    r = await client.post(f"/knowledge-bases/{kb}/coding", json={}, headers=h)
    assert r.status_code == 201, r.text
    exercise = r.json()["data"]["id"]
    r = await client.post(f"/knowledge-bases/{kb}/learn/reports", json={}, headers=h)
    assert r.status_code == 201, r.text

    now = datetime.now(UTC)
    question = {"id": "q0", "kind": "choice", "prompt": "p", "choices": ["a", "b"], "answer": "0"}
    await review_service.add_from_round(
        db,
        A,
        kb,
        round_id,
        [question],
        [{"question_id": "q0", "right": False, "section_id": section}],
        now,
    )
    card = str((await db.review_cards.find_one({"owner_id": A}))["_id"])
    memory = await memory_repo.insert(db, A, "goal", "learn python", kb, now)
    r = await client.post("/me/access-tokens", json={"name": "cli"}, headers=h)
    token_id = r.json()["data"]["item"]["id"]
    # 分享链接打开着: A 在分享, 看 B 能不能不靠链接就读到
    assert (await client.post(f"/knowledge-bases/{kb}/share", headers=h)).status_code == 200

    return {
        "kb_id": kb,
        "doc_id": doc,
        "section_id": section,
        "page_no": "1",
        "round_id": round_id,
        "exam_id": exam,
        "exercise_id": exercise,
        "card_id": card,
        "memory_id": memory,
        "token_id": token_id,
    }


async def test_another_user_cannot_touch_anything_by_id(client, db, learn_saver, share_links_on):
    ids = await _a_world(client, db)
    rejected: list[str] = []
    for method, template in _operations():
        if "{" not in template or (method, template) in ALLOWLIST:
            continue
        names = {part[1:-1] for part in template.split("/") if part.startswith("{")}
        missing = names - ids.keys()
        assert not missing, (
            f"{method} {template}: 新的路径参数 {missing}, 在 _a_world 里给一个 A 的 id"
        )
        r = await _request(client, method, template, ids, as_user(B))
        assert r.status_code != 422, (
            f"{method} {template}: 422, 在 BODIES 里补一个合法的请求体: {r.text}"
        )
        if (method, template) in IDEMPOTENT_DELETES and r.status_code == 204:
            continue
        assert r.status_code == 404, (
            f"越权: B 调 {method} {template} 得到 {r.status_code}: {r.text[:300]}"
        )
        # 404 必须是我们自己的 "不存在" 错误码 (知识库 / 文档 / 轮次...), 不是路由没找到
        assert r.json()["code"] // 10000 == 404 and r.json()["code"] != 4040001, r.text
        rejected.append(f"{method} {template}")
    assert len(rejected) >= 30  # 防止 OpenAPI 读不到时整个测试 "空跑通过"

    # 对照组: A 用同样的 id 读得到 - 上面的 404 不是因为 id 是假的; 顺带证明 B 的删除一个都没生效
    for method, template in _operations():
        if method != "GET" or "{" not in template or (method, template) in ALLOWLIST:
            continue
        if template in OWNER_GET_SKIP:
            continue
        r = await client.get(_fill(template, ids), headers=as_user(A))
        assert r.status_code == 200, f"A 读自己的 {template} 得到 {r.status_code}: {r.text[:300]}"
    kb = (await client.get(f"/knowledge-bases/{ids['kb_id']}", headers=as_user(A))).json()["data"]
    assert kb["name"] == "kb" and kb["document_count"] == 1
    assert (await db.memories.find_one({"owner_id": A}))["text"] == "learn python"
    tokens = (await client.get("/me/access-tokens", headers=as_user(A))).json()["data"]
    assert [t["id"] for t in tokens] == [ids["token_id"]]


async def test_anonymous_calls_are_401(client, db):
    ids = {
        name: "6b0902aea9aad40d200e3acc"
        for name in ("kb_id", "doc_id", "round_id", "exam_id", "card_id", "memory_id")
    } | {
        "section_id": "x:0",
        "page_no": "1",
        "exercise_id": "x",
        "token_id": "x",
        "provider": "github",
        "qr_id": "x",
        "token": "x",
    }
    checked = 0
    for method, template in _operations():
        if template.startswith(PUBLIC_PREFIXES):
            continue
        r = await _request(client, method, template, ids, {})
        # 扫码确认这几个先检查 "是不是 App 发来的" (403 APP_REQUIRED), 一样是什么都没读就拒绝了
        app_only = r.status_code == 403 and r.json()["code"] == ErrorCode.APP_REQUIRED
        assert r.status_code == 401 or app_only, (
            f"不带身份调 {method} {template} 得到 {r.status_code}"
        )
        checked += 1
    assert checked >= 50


@pytest.fixture
def b_is_demo(client, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "learn_demo_users", [A, B])


async def test_ids_inside_request_bodies_are_checked_too(
    client, db, learn_saver, b_is_demo, share_links_on
):
    """B 在自己的知识库里, 请求体里填 A 的文档 / 节 / 报告 id: 不能借此读到 A 的原文."""
    ids = await _a_world(client, db)
    report = (
        await client.get(
            f"/knowledge-bases/{ids['kb_id']}/learn/reports/latest", headers=as_user(A)
        )
    ).json()["data"]["id"]
    bob = as_user(B)
    kb_b = await make_kb(client, user=B)
    await upload(client, kb_b, "b.md", DOC, user=B)
    assert await run_worker(db)

    attempts = [
        (
            f"/knowledge-bases/{kb_b}/learn/rounds",
            {"level": "document", "document_id": ids["doc_id"]},
        ),
        (
            f"/knowledge-bases/{kb_b}/learn/rounds",
            {"level": "section", "section_id": ids["section_id"]},
        ),
        (f"/knowledge-bases/{kb_b}/learn/rounds", {"level": "report", "report_id": report}),
        (f"/knowledge-bases/{kb_b}/exams/blueprint", {"sample_doc_id": ids["doc_id"]}),
        (f"/knowledge-bases/{kb_b}/exams", {"blueprint": BLUEPRINT, "doc_ids": [ids["doc_id"]]}),
        (f"/knowledge-bases/{kb_b}/coding", {"section_id": ids["section_id"]}),
    ]
    for path, body in attempts:
        r = await client.post(path, json=body, headers=bob)
        assert 400 <= r.status_code < 500, (
            f"越权: {path} {body} 得到 {r.status_code}: {r.text[:300]}"
        )
