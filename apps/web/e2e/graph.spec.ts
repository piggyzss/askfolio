/**
 * 知识点图谱: 还没生成时, 主人看到说明和「生成」按钮 (不点: 生成要调平台的模型, 花钱).
 * 生成、合并、分组、摘要和智能体的两个工具在后端 tests/test_graph.py.
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

test("no concept map yet: the owner can start building one", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Graph notes");
  // 入口在 Learn 标签的「更多练法」, 那里要有文档才显示; 这个知识库是空的, 直接打开图谱页
  await page.goto(`/kb/${kbId}/graph`);
  await expect(page.getByText("No concept map yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Build concept map" })).toBeVisible();
});
