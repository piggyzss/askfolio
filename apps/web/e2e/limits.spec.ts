/**
 * 额度和上限的统一提示 (docs/ideas/platform/quota-notice.md):
 *   - 纯文本文件字数超了: 上传时就拒, 提示说上限、怎么办、这份有多少字 (不等入库处理到一半才失败)
 *   - 「添加网页」弹窗一打开就说今天还剩几个 (用完之前就知道)
 * 「升级 Pro」按钮由后端开关 features.upgrade_offer 决定, 开发环境关着, 这里确认它不出现.
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser, uploadDocument } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

test("a text file with too much text is refused at upload, with its size", async ({ page, request }) => {
  const id = await createKnowledgeBase(request, "Limits");
  await page.goto(`/kb/${id}`);
  // 32 万字 (上限 30 万), 文件本身才 320 KB, 不碰 4 MB 的大小上限
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name: "long.md", mimeType: "text/markdown", buffer: Buffer.from("a ".repeat(160_000)) });
  const alert = page.getByRole("alert").filter({ hasText: "long.md" });
  await expect(alert).toContainText("more than 300,000 characters");
  await expect(alert).toContainText("This one has 320,000.");
  await expect(alert.getByRole("link", { name: "Upgrade to Pro" })).toHaveCount(0);
  // 没有建出一份会失败的文档
  await expect(page.getByText("long.md", { exact: true })).toHaveCount(0);
});

test("adding a web page says how many imports are left today (empty library card, then the dialog)", async ({ page, request }) => {
  const id = await createKnowledgeBase(request, "Limits");
  // 空知识库: 「添加网页」是和上传并排的一张卡片, 网址直接贴在卡片上
  await page.goto(`/kb/${id}`);
  await expect(page.getByRole("textbox", { name: "Web page link" })).toBeVisible();
  await expect(page.getByText(/^\d+ of \d+ left today$/)).toBeVisible();
  // 有文档以后: 工具栏的淡天蓝按钮打开小窗
  await uploadDocument(request, id, "note.md", "# Note\n\nSome text.");
  await page.goto(`/kb/${id}?tab=documents`);
  await page.getByRole("button", { name: "Add web page" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a web page" });
  await expect(dialog.getByText(/^\d+ of \d+ left today$/)).toBeVisible();
});
