"""错误响应的统一格式.

不管错误从哪里来, 前端拿到的都是 {"error": {code, message, retryable, details}}.
"""

from http import HTTPStatus

import pytest
from app.core.errors import ErrorCode
from tests.conftest import ALICE, as_user, make_kb


@pytest.mark.parametrize("code", list(ErrorCode))
def test_error_code_layout(code):
    # 7 位 = HTTP 状态码 + 2 位模块 + 2 位序号; 前 3 位必须是一个真实的错误状态码
    assert 1_000_000 <= code < 10_000_000
    status = HTTPStatus(code.http_status)
    assert status.is_client_error or status.is_server_error
    # 模块: 通用, 知识库, 文档, 问答, 设置, 登录, 学习, 个人资料, 记忆
    assert code // 100 % 100 in (0, 1, 2, 3, 4, 5, 6, 7, 8)


async def test_missing_user_is_401_with_code(client):
    r = await client.get("/knowledge-bases")
    assert r.status_code == 401
    assert r.json()["code"] == ErrorCode.UNAUTHORIZED


async def test_unknown_route_uses_the_same_format(client):
    r = await client.get("/no-such-route", headers=as_user(ALICE))
    assert r.status_code == 404
    assert r.json()["code"] == ErrorCode.ROUTE_NOT_FOUND


async def test_unsupported_file_type_lists_allowed_types(client):
    kb_id = await make_kb(client)
    r = await client.post(
        f"/knowledge-bases/{kb_id}/documents",
        # 老的 .doc (二进制格式) 不支持, 只支持 .docx
        files={"file": ("a.doc", b"\xd0\xcf\x11\xe0", "application/msword")},
        headers=as_user(ALICE),
    )
    assert r.status_code == 415
    error = r.json()
    assert error["code"] == ErrorCode.UNSUPPORTED_FILE_TYPE
    # 前端用 details 自己拼文案, 不去解析 message
    assert error["details"] == {"allowed": [".md", ".txt", ".pdf", ".docx"]}


async def test_file_too_large_carries_the_limit(client, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("ASKFOLIO_MAX_UPLOAD_BYTES", "10")
    get_settings.cache_clear()
    kb_id = await make_kb(client)
    r = await client.post(
        f"/knowledge-bases/{kb_id}/documents",
        files={"file": ("a.md", b"x" * 11, "text/markdown")},
        headers=as_user(ALICE),
    )
    assert r.status_code == 413
    assert r.json()["code"] == ErrorCode.FILE_TOO_LARGE
    details = r.json()["details"]
    assert details["max_bytes"] == 10  # 旧版 App 读这个
    # 所有超上限的错误都带同一个形状的 quota (core/errors.py 的 quota_details)
    assert details["quota"] == {"kind": "file_size", "limit": 10, "used": 11, "resets_at": None}


async def test_document_and_kb_not_found_have_different_codes(client):
    kb = await client.get("/knowledge-bases/aaaaaaaaaaaaaaaaaaaaaaaa", headers=as_user(ALICE))
    doc = await client.get("/documents/aaaaaaaaaaaaaaaaaaaaaaaa", headers=as_user(ALICE))
    assert (kb.status_code, doc.status_code) == (404, 404)
    assert kb.json()["code"] == ErrorCode.KB_NOT_FOUND
    assert doc.json()["code"] == ErrorCode.DOCUMENT_NOT_FOUND
