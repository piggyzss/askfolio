/**
 * 知识点图谱: 还没生成时, 主人看到说明和「生成」按钮 (不点: 生成要调平台的模型, 花钱).
 * 生成、合并、分组、摘要和智能体的两个工具在后端 tests/test_graph.py.
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

test("no concept map yet: the owner can start building one", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Graph notes");
  await page.goto(`/kb/${kbId}`);
  await page.getByRole("link", { name: "Concept map" }).click();
  await expect(page).toHaveURL(new RegExp(`/kb/${kbId}/graph$`));
  await expect(page.getByText("No concept map yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Build concept map" })).toBeVisible();
});
