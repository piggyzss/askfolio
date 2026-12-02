"""个人资料: 昵称, 上传头像, 移除照片; 自己设的不会被下次登录覆盖."""

import io

from tests.conftest import ALICE, BOB, as_user

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
WEBP = b"RIFF\x24\x00\x00\x00WEBPVP8 " + b"\x00" * 64


async def oauth_login(client, account="1", name="Ada", image="https://github.example/ada.png"):
    r = await client.post(
        "/auth/oauth",
        json={"provider": "github", "provider_account_id": account, "name": name, "image": image},
    )
    return r.json()["data"]


async def profile(client, user=ALICE):
    return (await client.get("/me/profile", headers=as_user(user))).json()["data"]


async def test_defaults_come_from_the_sign_in_method(client) -> None:
    await oauth_login(client)
    p = await profile(client)
    assert p["user"]["name"] == "Ada"
    assert p["user"]["avatar"] == {
        "kind": "url",
        "url": "https://github.example/ada.png",
        "version": None,
    }
    assert p["nickname"] is None
    assert p["custom_avatar"] is False


async def test_nickname_wins_and_survives_the_next_sign_in(client) -> None:
    await oauth_login(client)
    r = await client.put(
        "/me/profile/nickname", json={"nickname": "  小明  "}, headers=as_user(ALICE)
    )
    assert r.json()["data"]["user"]["name"] == "小明"  # 前后空白去掉

    # 下次用 GitHub 登录: GitHub 的名字照常刷新, 但显示的还是自己设的昵称
    user = await oauth_login(client, name="Ada Lovelace")
    assert user["name"] == "小明"
    p = await profile(client)
    assert p["provider_name"] == "Ada Lovelace"

    # 清空 = 恢复成 GitHub 的名字
    r = await client.put("/me/profile/nickname", json={"nickname": ""}, headers=as_user(ALICE))
    assert r.json()["data"]["user"]["name"] == "Ada Lovelace"


async def test_nickname_length_is_limited(client) -> None:
    await oauth_login(client)
    r = await client.put(
        "/me/profile/nickname", json={"nickname": "x" * 31}, headers=as_user(ALICE)
    )
    assert r.status_code == 422


async def test_upload_read_replace_and_reset(client) -> None:
    await oauth_login(client)
    files = {"file": ("a.png", io.BytesIO(PNG), "image/png")}
    r = await client.put("/me/profile/avatar", files=files, headers=as_user(ALICE))
    assert r.status_code == 200
    assert r.json()["data"]["user"]["avatar"]["version"] == 1

    got = await client.get("/me/profile/avatar", headers=as_user(ALICE))
    assert got.content == PNG
    assert got.headers["content-type"] == "image/png"

    # 再传一张: version 加一, 换了地址浏览器才不会用缓存里的旧图
    files = {"file": ("b.webp", io.BytesIO(WEBP), "image/webp")}
    r = await client.put("/me/profile/avatar", files=files, headers=as_user(ALICE))
    assert r.json()["data"]["user"]["avatar"]["version"] == 2

    # 恢复默认: 回到 GitHub 的头像, 上传的图片删掉
    r = await client.delete("/me/profile/avatar", headers=as_user(ALICE))
    assert r.json()["data"]["user"]["avatar"]["kind"] == "url"
    assert (await client.get("/me/profile/avatar", headers=as_user(ALICE))).status_code == 404


async def test_upload_checks_content_not_file_name(client) -> None:
    await oauth_login(client)
    files = {"file": ("evil.png", io.BytesIO(b"<svg onload=alert(1)>"), "image/png")}
    r = await client.put("/me/profile/avatar", files=files, headers=as_user(ALICE))
    assert r.status_code == 415
    files = {"file": ("big.png", io.BytesIO(PNG + b"\x00" * 300_000), "image/png")}
    r = await client.put("/me/profile/avatar", files=files, headers=as_user(ALICE))
    assert r.status_code == 413


async def test_each_user_only_sees_their_own(client) -> None:
    await oauth_login(client, account="1")
    await oauth_login(client, account="2", name="Bob", image=None)
    files = {"file": ("a.png", io.BytesIO(PNG), "image/png")}
    await client.put("/me/profile/avatar", files=files, headers=as_user(ALICE))
    assert (await client.get("/me/profile/avatar", headers=as_user(BOB))).status_code == 404
    assert (await profile(client, BOB))["user"]["avatar"] is None


async def test_ai_consent_is_kept_on_the_account(client) -> None:
    await oauth_login(client)
    r = await client.get("/me/profile/ai-consent", headers=as_user(ALICE))
    assert r.json()["data"] == {"version": None}
    r = await client.put("/me/profile/ai-consent", json={"version": "3"}, headers=as_user(ALICE))
    assert r.status_code == 200 and r.json()["data"] == {"version": "3"}
    # 换一台设备 (同一个账号) 也算同意过
    r = await client.get("/me/profile/ai-consent", headers=as_user(ALICE))
    assert r.json()["data"] == {"version": "3"}
    r = await client.put("/me/profile/ai-consent", json={"version": ""}, headers=as_user(ALICE))
    assert r.status_code == 422
