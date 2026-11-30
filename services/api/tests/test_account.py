"""注销账号 (DELETE /me): 这个用户的数据全部硬删, 别人的不动; 删完登录失效; 可以重复执行.
外加 App Store 审核账号 (ReviewSms): 只有那一个号码用固定验证码, 其他号码照常.
"""

import importlib
import pkgutil
from datetime import UTC, datetime

import app
import pytest
from app.core.config import Settings
from app.modules.auth.clients.sms import FakeSms, ReviewSms
from app.modules.auth.repositories import user_data
from app.modules.learn.graph.checkpoint import CHECKPOINTS, WRITES
from pydantic import ValidationError
from tests.conftest import BOB, as_user, make_kb, upload
from tests.test_sessions import PHONE, bearer, phone_sign_in, sms  # noqa: F401 (sms 是 fixture)

NOW = datetime(2026, 11, 24, tzinfo=UTC)


async def seed_learning(db, user: str, kb_id: str, doc_id: str) -> None:
    """不走真的练习 (要调模型), 直接写进各个集合: 每个集合一条这个人的记录."""
    await db["learn_rounds"].insert_one(
        {"_id": f"r-{user}-{kb_id}", "owner_id": user, "kb_id": kb_id, "doc_ids": [doc_id]}
    )
    await db[CHECKPOINTS].insert_one({"thread_id": f"r-{user}-{kb_id}"})
    await db[WRITES].insert_one({"thread_id": f"r-{user}-{kb_id}"})
    await db["learn_answers"].insert_one({"owner_id": user, "kb_id": kb_id, "doc_id": doc_id})
    await db["learn_preferences"].insert_one(
        {"_id": f"{user}:{kb_id}", "owner_id": user, "kb_id": kb_id}
    )
    await db["learn_reports"].insert_one({"owner_id": user, "kb_id": kb_id, "created_at": NOW})
    await db["review_logs"].insert_one(
        {"owner_id": user, "card_id": f"c-{user}", "kb_id": kb_id, "doc_id": doc_id}
    )
    await db["ask_history"].insert_one({"owner_id": user, "kb_id": kb_id, "deleted": False})
    await db["llm_usage"].insert_one({"user_id": user, "kb_id": kb_id, "created_at": NOW})
    await db["document_texts"].insert_one({"_id": doc_id, "text": "hello"})
    await db["document_sections"].insert_one({"doc_id": doc_id, "kb_id": kb_id})
    await db["document_suggestions"].insert_one({"_id": doc_id, "kb_id": kb_id, "questions": []})


async def mentions(db, values: set[str]) -> list[str]:
    """哪些集合里还有记录提到这些 id (任何一个顶层字段的值, 或者数组里的值)."""
    found = []
    for name in await db.list_collection_names():
        async for row in db[name].find({}):
            for v in row.values():
                items = v if isinstance(v, list) else [v]
                if any(str(i) in values for i in items):
                    found.append(f"{name}: {row}")
    return found


async def test_delete_account_erases_everything_of_this_user_only(client, db, sms) -> None:  # noqa: F811
    pair = await phone_sign_in(client)
    me = pair["user"]["id"]
    auth = bearer(pair["access_token"])

    # 我: 一个知识库 + 一份文档 + 一个已经删掉 (软删除, 还在保留期) 的知识库, 改过昵称
    r = await client.post(
        "/knowledge-bases", json={"name": "mine", "visibility": "private"}, headers=auth
    )
    kb = r.json()["data"]["id"]
    doc = (
        await client.post(
            f"/knowledge-bases/{kb}/documents",
            files={"file": ("a.md", b"# hi", "text/markdown")},
            headers=auth,
        )
    ).json()["data"]["id"]
    old = (
        await client.post(
            "/knowledge-bases", json={"name": "old", "visibility": "private"}, headers=auth
        )
    ).json()["data"]["id"]
    assert (await client.delete(f"/knowledge-bases/{old}", headers=auth)).status_code == 204
    await client.put("/me/profile/nickname", json={"nickname": "小明"}, headers=auth)
    await seed_learning(db, me, kb, doc)

    # 别人 (Bob): 自己的知识库和文档.
    # 另外 Bob 在我的知识库上留了记录 (以前公开过), 我在 Bob 的上面也有
    bob_kb = await make_kb(client, user=BOB)
    bob_doc = (await upload(client, bob_kb, user=BOB)).json()["data"]["id"]
    await seed_learning(db, BOB, bob_kb, bob_doc)
    await db["ask_history"].insert_one({"owner_id": BOB, "kb_id": kb, "deleted": False})
    await db["ask_history"].insert_one({"owner_id": me, "kb_id": bob_kb, "deleted": False})

    assert (await client.delete("/me", headers=auth)).status_code == 204

    # 我的: 一条不剩 (用户 id, 知识库 id, 文档 id 都不再出现在任何集合里; 账本例外, 见下)
    leftovers = await mentions(db, {me, kb, doc, old})
    assert leftovers == [], leftovers
    # 账本还在, 但认不出是谁
    assert await db["llm_usage"].count_documents({"user_id": user_data.DELETED_USER}) == 1

    # Bob 的: 都还在 (除了 Bob 留在我知识库上的那条, 那个知识库已经没了)
    assert (await client.get(f"/knowledge-bases/{bob_kb}", headers=as_user(BOB))).status_code == 200
    assert (await client.get(f"/documents/{bob_doc}", headers=as_user(BOB))).status_code == 200
    for coll in (
        "learn_rounds",
        "learn_answers",
        "learn_preferences",
        "learn_reports",
        "review_logs",
        "llm_usage",
        CHECKPOINTS,
    ):
        assert await db[coll].count_documents({}) >= 1, coll
    assert await db["ask_history"].count_documents({"owner_id": BOB}) == 1
    # 原始文件只删了我的 (经 BlobStore.purge), Bob 那份还在
    assert await db["document_blobs"].count_documents({}) == 1

    # 登录失效: 刷新令牌续不上; 手上的访问令牌读资料得到「登录失效」
    assert (
        await client.post("/session/refresh", json={"refresh_token": pair["refresh_token"]})
    ).status_code == 401
    assert (await client.get("/me", headers=auth)).status_code == 401

    # 再删一次也不报错 (中途崩了可以重来)
    assert (await client.delete("/me", headers=auth)).status_code == 204

    # 同一个号码再登录: 全新的用户, 什么都没有
    again = await phone_sign_in(client)
    assert again["user"]["id"] != me
    listing = await client.get("/knowledge-bases", headers=bearer(again["access_token"]))
    assert listing.json()["data"]["items"] == []


def test_every_collection_is_accounted_for() -> None:
    """新加一个集合, 就要决定注销时它怎么处理:
    删 (OWNED_BY_USER / BY_KB / 另外处理), 或者写明为什么不删 (KEPT)."""
    covered = (
        {c for c, _ in user_data.OWNED_BY_USER}
        | set(user_data.BY_KB)
        | set(user_data.KEPT)
        | set(user_data.HANDLED_SEPARATELY)
    )
    declared = set()
    # 存储层分散在各模块里 (repository.py, 或 repositories/ 包): 把它们全找出来
    for info in pkgutil.walk_packages(app.__path__, "app."):
        if info.name.rsplit(".", 1)[-1] != "repository" and ".repositories." not in info.name:
            continue
        module = importlib.import_module(info.name)
        for name in ("COLLECTION", "PARENTS", "CHILDREN", "BLOBS"):
            value = getattr(module, name, None)
            if isinstance(value, str):
                declared.add(value)
    declared |= {CHECKPOINTS, WRITES}
    assert declared - covered == set()


# - App Store 审核账号 -


async def test_review_number_uses_the_fixed_code_and_sends_nothing() -> None:
    class Spy(FakeSms):
        sent: list[str] = []

        async def send_code(self, phone: str) -> None:
            self.sent.append(phone)

    inner = Spy()
    review = ReviewSms(inner, "13800000000", "246810")
    await review.send_code("13800000000")
    assert inner.sent == []  # 审核号码不发短信
    assert await review.check_code("13800000000", "246810")
    assert not await review.check_code("13800000000", "000000")
    # 其他号码原样交给真正的短信服务
    await review.send_code(PHONE)
    assert inner.sent == [PHONE]
    assert await review.check_code(PHONE, "000000")
    assert not await review.check_code(PHONE, "246810")


@pytest.mark.parametrize(
    "env",
    [
        {"review_phone": "13800000000"},  # 只配一半
        {"review_code": "246810"},
        {"review_phone": "138", "review_code": "246810"},  # 号码不是 11 位
        {"review_phone": "13800000000", "review_code": "000000"},  # 开发用的万能码
        {"review_phone": "13800000000", "review_code": "12345"},  # 不是 6 位
    ],
)
def test_review_account_config_is_checked(env: dict[str, str]) -> None:
    with pytest.raises(ValidationError):
        Settings(environment="development", **env)  # type: ignore[arg-type]
