/**
 * 顶栏搜索 (docs/ideas/platform/global-search.md): ⌘K 打开, 按知识库名字、文档标题、使用说明的标题找, 不搜正文;
 * 回车打开第一条 (文档 → 知识库页上的文档抽屉).
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser, uploadDocument } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetUser(request);
});

test("search titles from the header, not the text inside documents", async ({ page, request }) => {
  const kb = await createKnowledgeBase(request, "Search Garden");
  await uploadDocument(request, kb, "Photosynthesis notes.md", "# Light\n\nChlorophyll is only in the text, not the title.");

  await page.goto("/");
  await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
  const dialog = page.getByRole("dialog", { name: "Search" });
  const box = dialog.getByRole("searchbox");

  await box.fill("garden");
  await expect(dialog.getByRole("option", { name: /Search Garden/ })).toBeVisible();

  await box.fill("PHOTOSYNTHESIS");
  await expect(dialog.getByRole("option", { name: /Photosynthesis notes\.md/ })).toBeVisible();

  // 正文里的词搜不到
  await box.fill("chlorophyll");
  await expect(dialog.getByText("Nothing named “chlorophyll”.")).toBeVisible();

  // 使用说明 (文档站的页面; 开发环境 MCP 开着, 文档站也开着)
  await box.fill("tool reference");
  await expect(dialog.getByRole("option", { name: /Tool reference/ })).toBeVisible();

  // 回车打开第一条: 文档在知识库页上的抽屉里打开
  await box.fill("photosynthesis");
  await expect(dialog.getByRole("option", { name: /Photosynthesis notes\.md/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/kb/${kb}\\?.*doc=`), { timeout: 30_000 });
});
