/**
 * 分享链接 (docs/ideas/account/share-link.md): 主人生成链接 → 另一个人打开就成了读者 (只读) → 主人停止分享, 链接失效.
 * 第二个人: 用 AUTH_SECRET 现签一个会话 cookie (和 auth.setup.ts 同一个做法).
 */

import { expect, type Page, test } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { API_URL, createKnowledgeBase, resetUser, uploadDocument } from "./helpers";

const READER = "github:e2e-reader";

async function signInAs(page: Page, uid: string) {
  process.loadEnvFile(".env.local");
  const cookie = "authjs.session-token";
  const value = await encode({ token: { uid, name: "Reader", sub: uid }, secret: process.env.AUTH_SECRET!, salt: cookie });
  await page.context().addCookies([{ name: cookie, value, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" }]);
}

// 分享链接先关掉了 (src/lib/features.ts 的 SHARE_LINKS_ENABLED): 两边的开关都打开时才跑
test.skip(process.env.NEXT_PUBLIC_FEATURE_SHARE !== "on", "分享链接已关闭 (NEXT_PUBLIC_FEATURE_SHARE / ASKFOLIO_SHARE_LINKS_ENABLED)");

test.beforeEach(async ({ request }) => resetUser(request));

test("share a library with a link, then stop sharing", async ({ page, browser, request }) => {
  const kbId = await createKnowledgeBase(request, "Shared notes");
  await uploadDocument(request, kbId, "notes.md", "# Shared\n\nHello reader.");
  await page.goto(`/kb/${kbId}`);

  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.getByRole("button", { name: "Create share link" }).click();
  const link = page.getByRole("textbox", { name: "Copy link" });
  await expect(link).toHaveValue(/\/share\/[\w-]+$/);
  const url = await link.inputValue();
  await expect(page.getByText("Nobody has joined yet.")).toBeVisible();

  // 另一个人打开链接: 加入成读者, 看到只读的知识库; 首页「Shared with you」里有它
  const other = await browser.newPage();
  await signInAs(other, READER);
  await other.goto(url);
  await expect(other).toHaveURL(new RegExp(`/kb/${kbId}`));
  await expect(other.getByText("Shared with you").first()).toBeVisible();
  await expect(other.getByText("notes.md")).toBeVisible();
  await other.goto("/");
  await expect(other.getByRole("heading", { name: "Shared with you" })).toBeVisible();
  await expect(other.getByText("Shared notes")).toBeVisible();

  // 主人停止分享: 链接失效, 读者也看不到了
  await page.reload();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByText("1 person joined with this link.")).toBeVisible();
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await page.getByRole("dialog", { name: "Stop sharing?" }).getByRole("button", { name: "Delete" }).click();
  await other.goto(url);
  await expect(other.getByText("This link doesn’t work")).toBeVisible();
  await other.close();
  // 清掉第二个人留在这个知识库上的东西 (resetUser 只管 e2e 用户自己)
  await request.delete(`${API_URL}/knowledge-bases/${kbId}`, { headers: { "X-User-Id": "github:e2e-user" } }).catch(() => {});
});
