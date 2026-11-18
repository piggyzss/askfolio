/**
 * 桌面端登录的交接 (docs/ideas/multi-platform.md "登录"), 只测网页这一侧:
 *   已登录的浏览器 (= 系统浏览器) 打开 /desktop/handoff → 跳到本机端口, 带着一次性凭证
 *   另一个没登录的浏览器 (= 桌面窗口) 打开 /desktop/exchange → 用凭证登录
 * GitHub / Google 授权页点不了, 所以从 "已经登录" 开始测 (e2e 用户的会话是 auth.setup.ts 签的).
 */

import { expect, test } from "@playwright/test";
import { E2E_USER } from "./helpers";

const STATE = "s".repeat(32);

test("a signed-in browser hands a one-time code to the desktop app, which signs the desktop window in", async ({ request, browser }) => {
  const handoff = await request.get(`/desktop/handoff?port=51234&state=${STATE}`, { maxRedirects: 0 });
  expect(handoff.status()).toBe(307);
  // 只跳回本机的这个端口, state 原样带回
  const back = new URL(handoff.headers().location);
  expect(back.origin + back.pathname).toBe("http://127.0.0.1:51234/callback");
  expect(back.searchParams.get("state")).toBe(STATE);
  const code = back.searchParams.get("code")!;

  // 桌面窗口: 一个没有登录的浏览器
  const desktop = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await desktop.newPage();
  await page.goto(`/desktop/exchange?code=${encodeURIComponent(code)}&next=/settings`);
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByText(E2E_USER.name).first()).toBeVisible();
  await desktop.close();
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
  const bad = await request.get(`/desktop/handoff?port=80&state=${STATE}`, { maxRedirects: 0 });
  expect(bad.status()).toBe(400);
  const noState = await request.get("/desktop/sign-in?provider=github&port=51234", { maxRedirects: 0 });
  expect(noState.status()).toBe(400);
});
