"""提问相关测试共用的小工具: 建一个能提问的知识库, 发一次提问, 解析流式返回 (SSE)."""

import json

from tests.conftest import ALICE, as_user, make_kb, run_worker, upload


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
