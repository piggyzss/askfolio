/**
 * 扫码登录网页 + 网页版的 Learn 只给 App 用户 (docs/ideas/account/app-unlock-qr-login.md).
 *
 * 手机 App 这一侧用接口模拟: 用后端的开发密钥给测试用户签一个 App 的访问令牌 (和 App 登录后拿到的一样),
 * 再调「扫码」「确认」. 不发短信, 不用真手机.
 */

import { execFileSync } from "node:child_process";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { API_URL, E2E_USER } from "./helpers";

const API_DIR = path.resolve(__dirname, "../../../services/api");

/** 后端开发环境的签名密钥签一个访问令牌: 等于这个用户在手机 App 里登录了 */
function appAccessToken(userId: string): string {
  const script = [
    "import sys",
    "from datetime import UTC, datetime, timedelta",
    "from app.modules.auth.services.sessions import signing_secret",
    "from app.modules.auth.services.tokens import create_access_token",
    `sys.stdout.write(create_access_token(${JSON.stringify(userId)}, secret=signing_secret(), now=datetime.now(UTC), ttl=timedelta(minutes=5)))`,
  ].join("\n");
  return execFileSync("uv", ["run", "python", "-c", script], { cwd: API_DIR }).toString();
}

test.describe("QR sign-in", () => {
  test.use({ storageState: { cookies: [], origins: [] } }); // 没登录

  test("scanning with the app signs the browser in", async ({ page, request }) => {
    await page.goto("/login");
    const qr = page.locator("svg[data-qr-link]");
    await expect(qr).toBeVisible();
    const id = (await qr.getAttribute("data-qr-link"))!.replace("askfolio://qr/", "");
    const app = { Authorization: `Bearer ${appAccessToken(E2E_USER.id)}` };

    // App 扫到: 网页提示去手机上确认
    expect((await request.post(`${API_URL}/qr/${id}/scan`, { headers: app })).ok()).toBe(true);
    await expect(page.getByRole("status").filter({ hasText: /Confirm on your phone|请在手机上确认/ })).toBeVisible();

    // 确认: 网页自己登录, 离开登录页
    expect((await request.post(`${API_URL}/qr/${id}/approve`, { headers: app })).ok()).toBe(true);
    await page.waitForURL((url) => !url.pathname.startsWith("/login"));
    await expect(page.getByRole("button", { name: /Sign out|退出/ })).toBeVisible();
  });

  test("cancelling on the phone shows it on the web", async ({ page, request }) => {
    await page.goto("/login");
    const qr = page.locator("svg[data-qr-link]");
    const id = (await qr.getAttribute("data-qr-link"))!.replace("askfolio://qr/", "");
    const app = { Authorization: `Bearer ${appAccessToken(E2E_USER.id)}` };
    await request.post(`${API_URL}/qr/${id}/reject`, { headers: app });
    await expect(page.getByRole("status").filter({ hasText: /Cancelled on your phone|已在手机上取消/ })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("Learn needs the app", () => {
  // 一个只在网页登录过的用户 (不是 e2e 测试用户: 那个在开发环境里一直放行)
  const WEB_ONLY = "github:e2e-web-only";
  const internal = process.env.ASKFOLIO_INTERNAL_API_KEY;
  const asWebOnly = { "X-User-Id": WEB_ONLY, ...(internal ? { "X-Internal-Key": internal } : {}) };

  test.use({ storageState: { cookies: [], origins: [] } });

  test("the report page explains how to unlock", async ({ context, page, request }) => {
    process.loadEnvFile(".env.local");
    const cookie = "authjs.session-token";
    const value = await encode({ token: { uid: WEB_ONLY, name: "Web Only", sub: WEB_ONLY }, secret: process.env.AUTH_SECRET!, salt: cookie });
    await context.addCookies([{ name: cookie, value, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" }]);

    const kb = await request.post(`${API_URL}/knowledge-bases`, { headers: asWebOnly, data: { name: "locked", visibility: "private" } });
    const kbId = ((await kb.json()) as { data: { id: string } }).data.id;
    try {
      await page.goto(`/kb/${kbId}/report`);
      await expect(page.getByText(/Learn comes with the Askfolio app|学习功能随 Askfolio App 提供/)).toBeVisible();
      await expect(page.locator("svg[data-qr-link]")).toBeVisible(); // 已经有 App 的人: 扫码切换账号
    } finally {
      await request.delete(`${API_URL}/knowledge-bases/${kbId}`, { headers: asWebOnly });
    }
  });
});
