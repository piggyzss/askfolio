"""账号绑定 (docs/ideas/account/account-linking.md): 一个用户挂几种登录方式, 用哪种登录进来都是同一个人."""

from app.core.errors import ErrorCode
from tests.conftest import as_user, make_kb
from tests.test_sessions import PHONE, bearer, error_code, phone_sign_in, sms  # noqa: F401 (sms 是 fixture)


async def web_phone_user(client) -> str:
    r = await client.post("/auth/phone/verify", json={"phone": PHONE, "code": "000000"})
    return str(r.json()["data"]["id"])


async def github_user(client, account: str = "42") -> str:
    r = await client.post(
        "/auth/oauth",
        json={"provider": "github", "provider_account_id": account, "name": "Ada", "image": None},
    )
    return str(r.json()["data"]["id"])


async def methods(client, user: str) -> list[tuple[str, str]]:
    r = await client.get("/me/sign-in-methods", headers=as_user(user))
    return [(m["provider"], m["label"]) for m in r.json()["data"]]


async def bind_github(client, user: str, account: str = "42"):
    return await client.post(
        "/me/sign-in-methods/oauth",
        json={"provider": "github", "provider_account_id": account},
        headers=as_user(user),
    )


async def test_linked_methods_sign_in_as_the_same_person(client, sms) -> None:  # noqa: F811
    me = await web_phone_user(client)
    assert await methods(client, me) == [("phone", PHONE[-4:])]  # 手机号只给尾号

    r = await bind_github(client, me)
    assert r.status_code == 200
    assert await methods(client, me) == [("phone", PHONE[-4:]), ("github", "")]
    # 之后用 GitHub 登录, 进来的是同一个人
    assert await github_user(client) == me
    # 绑第二次: 什么都不变
    assert (await bind_github(client, me)).status_code == 200


async def test_a_method_owned_by_an_account_with_data_is_refused(client, sms) -> None:  # noqa: F811
    other = await github_user(client)
    await make_kb(client, user=other)  # 那个账号有自己的知识库
    me = await web_phone_user(client)
    r = await bind_github(client, me)
    assert r.status_code == 409 and error_code(r) == ErrorCode.SIGN_IN_METHOD_IN_USE
    assert await github_user(client) == other  # 原样属于那个账号


async def test_an_empty_account_is_merged_in(client, db, sms) -> None:  # noqa: F811
    other = await github_user(client)  # 只登录过, 什么都没建
    me = await web_phone_user(client)
    assert (await bind_github(client, me)).status_code == 200
    assert await github_user(client) == me
    assert await db["users"].count_documents({"_id": other}) == 0  # 空账号删掉了


async def test_one_of_each_kind(client, sms) -> None:  # noqa: F811
    me = await web_phone_user(client)
    await bind_github(client, me, "42")
    r = await bind_github(client, me, "43")
    assert r.status_code == 409 and error_code(r) == ErrorCode.SIGN_IN_METHOD_EXISTS


async def test_unlink_keeps_at_least_one(client, sms) -> None:  # noqa: F811
    me = await web_phone_user(client)
    r = await client.delete("/me/sign-in-methods/phone", headers=as_user(me))
    assert r.status_code == 409 and error_code(r) == ErrorCode.LAST_SIGN_IN_METHOD

    await bind_github(client, me)
    r = await client.delete("/me/sign-in-methods/phone", headers=as_user(me))
    assert r.status_code == 200
    assert await methods(client, me) == [("github", "")]
    # 解绑的手机号再登录: 是一个新用户
    assert await web_phone_user(client) != me


async def test_only_the_web_can_link_github(client, sms) -> None:  # noqa: F811
    pair = await phone_sign_in(client)
    r = await client.post(
        "/me/sign-in-methods/oauth",
        json={"provider": "github", "provider_account_id": "42"},
        headers=bearer(pair["access_token"]),
    )
    assert r.status_code == 403 and error_code(r) == ErrorCode.WEB_ONLY


async def test_link_a_phone_with_a_code(client, sms) -> None:  # noqa: F811
    me = await github_user(client)
    sent = await client.post(
        "/me/sign-in-methods/phone/code", json={"phone": PHONE}, headers=as_user(me)
    )
    assert sent.status_code == 200
    wrong = await client.post(
        "/me/sign-in-methods/phone", json={"phone": PHONE, "code": "123456"}, headers=as_user(me)
    )
    assert error_code(wrong) == ErrorCode.PHONE_CODE_INVALID
    r = await client.post(
        "/me/sign-in-methods/phone", json={"phone": PHONE, "code": "000000"}, headers=as_user(me)
    )
    assert r.status_code == 200
    assert await web_phone_user(client) == me  # 之后用这个手机号登录, 就是这个人
