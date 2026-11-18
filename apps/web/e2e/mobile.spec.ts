/**
 * 手机 App 的 GitHub / Google 登录交接 (lib/auth/mobile.ts), 测网页和后端两侧:
 *   已登录的浏览器 (= 手机的系统浏览器) 打开 /mobile/handoff → 跳到 askfolio://auth, 带着一次性登录码
 *   "App" 拿登录码 + code_verifier 直接调后端 POST /session/code → 令牌 → 带令牌调 GET /me
 * GitHub / Google 授权页点不了, 所以从 "已经登录" 开始测 (e2e 用户的会话是 auth.setup.ts 签的).
 */

import { createHash, randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { API_URL, E2E_USER } from "./helpers";

function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

test("a signed-in browser hands a code to the app, which trades it for tokens", async ({ request, playwright }) => {
  const { verifier, challenge } = pkce();
  const handoff = await request.get(`/mobile/handoff?code_challenge=${challenge}&redirect_uri=askfolio://auth`, {
    maxRedirects: 0,
  });
  expect(handoff.status()).toBe(307);
  const back = new URL(handoff.headers().location);
  expect(back.protocol).toBe("askfolio:");
  const code = back.searchParams.get("code")!;
  expect(code).toBeTruthy();

  // App 这一侧: 直接调后端, 不带服务间密钥, 也没有网页的 cookie
  const app = await playwright.request.newContext({ baseURL: API_URL });
  const exchanged = await app.post("/session/code", { data: { code, code_verifier: verifier } });
  expect(exchanged.status()).toBe(200);
  const pair = (await exchanged.json()).data;
  expect(pair.user.id).toBe(E2E_USER.id);

  const me = await app.get("/me", { headers: { Authorization: `Bearer ${pair.access_token}` } });
  expect((await me.json()).data.id).toBe(E2E_USER.id);

  // 登录码只能用一次
  const again = await app.post("/session/code", { data: { code, code_verifier: verifier } });
  expect(again.status()).toBe(401);
  await app.dispose();
});

test("handoff only goes back to the app's own scheme", async ({ request }) => {
  const { challenge } = pkce();
  const web = await request.get(`/mobile/handoff?code_challenge=${challenge}&redirect_uri=https://evil.example/cb`, {
    maxRedirects: 0,
  });
  expect(web.status()).toBe(400);
  const badChallenge = await request.get("/mobile/sign-in?provider=github&code_challenge=x&redirect_uri=askfolio://auth", {
    maxRedirects: 0,
  });
  expect(badChallenge.status()).toBe(400);
});
