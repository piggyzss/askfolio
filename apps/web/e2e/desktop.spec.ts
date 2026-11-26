/**
 * 桌面端登录的交接 (docs/ideas/platform/multi-platform.md "登录"), 只测网页这一侧:
 *   已登录的浏览器 (= 系统浏览器) 打开 /desktop/handoff → 跳到本机端口, 带着后端发的一次性登录码
 *   另一个没登录的浏览器 (= 桌面窗口) 打开 /desktop/exchange → 用登录码 + code_verifier 登录; 码只能用一次
 * GitHub / Google 授权页点不了, 所以从 "已经登录" 开始测 (e2e 用户的会话是 auth.setup.ts 签的).
 */

import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";

const STATE = "s".repeat(32);
// PKCE: 桌面 App 留着 verifier, 只把 challenge 交给浏览器
const VERIFIER = "v".repeat(43);
const CHALLENGE = createHash("sha256").update(VERIFIER).digest("base64url");
const HANDOFF = (port: number | string) => `/desktop/handoff?${new URLSearchParams({ port: String(port), state: STATE, code_challenge: CHALLENGE })}`;

test("a signed-in browser hands a one-time code to the desktop app, which signs the desktop window in once", async ({ request, browser }) => {
  const handoff = await request.get(HANDOFF(51234), { maxRedirects: 0 });
  expect(handoff.status()).toBe(307);
  // 只跳回本机的这个端口, state 原样带回
  const back = new URL(handoff.headers().location);
  expect(back.origin + back.pathname).toBe("http://127.0.0.1:51234/callback");
  expect(back.searchParams.get("state")).toBe(STATE);
  const code = back.searchParams.get("code")!;

  // 桌面窗口: 一个没有登录的浏览器
  const desktop = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await desktop.newPage();
  const exchange = `/desktop/exchange?${new URLSearchParams({ code, verifier: VERIFIER, next: "/settings" })}`;
  await page.goto(exchange);
  // 设置页要登录才能看: 停在这里 (没被送回登录页) 就是登录了. 不查名字: 用户资料来自后端,
  // 而 e2e 用户的名字只写在测试签的会话里 (auth.setup.ts), 后端里没有
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await desktop.close();

  // 同一个码再用一次: 不行 (一次性)
  const again = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const second = await again.newPage();
  await second.goto(exchange);
  await expect(second).toHaveURL(/\/login\?/);
  await again.close();
});

test("a bad or expired code goes back to the sign-in page with a message", async ({ browser }) => {
  const desktop = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await desktop.newPage();
  await page.goto("/desktop/exchange?code=not-a-code&next=/settings");
  await expect(page).toHaveURL(/\/login\?/);
  await expect(page.getByText("Couldn't finish signing in to the desktop app. Please sign in again.")).toBeVisible();
  await desktop.close();
});

test("handoff only goes back to a loopback port", async ({ request }) => {
  const bad = await request.get(HANDOFF(80), { maxRedirects: 0 });
  expect(bad.status()).toBe(400);
  const noState = await request.get(`/desktop/sign-in?provider=github&port=51234&code_challenge=${CHALLENGE}`, { maxRedirects: 0 });
  expect(noState.status()).toBe(400);
  // 没有 PKCE 的 challenge 也不行
  const noChallenge = await request.get(`/desktop/handoff?port=51234&state=${STATE}`, { maxRedirects: 0 });
  expect(noChallenge.status()).toBe(400);
});
