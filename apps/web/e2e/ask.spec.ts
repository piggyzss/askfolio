/**
 * 提问: 输入问题 → 问题显示成气泡, 输入框清空 → 回答流式出现.
 * 不调真模型: 拦下浏览器发给 /api/kb/{id}/ask 的请求, 直接回一段假的 SSE (和后端的事件格式一样).
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser, uploadDocument } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

function sse(chunks: string[]): string {
  const deltas = chunks.map((text) => `event: delta\ndata: ${JSON.stringify({ text })}\n\n`).join("");
  return `${deltas}event: done\ndata: ${JSON.stringify({ stop_reason: "end_turn", model: "fake", input_tokens: 1, output_tokens: 1 })}\n\n`;
}

test("ask a question and see the streamed answer", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Ask notes");
  await uploadDocument(request, kbId, "notes.md", "# Deploy\n\nUse Railway.");
  await page.route("**/api/kb/*/ask", (route) =>
    route.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream" },
      body: sse(["Use ", "Railway.\n\n", "Then set the key."]),
    }),
  );
  await page.goto(`/kb/${kbId}`);

  // 文档要先处理完, 提问框才可用 (页面会自动刷新)
  const input = page.getByRole("textbox", { name: "Question" });
  await expect(input).toBeEnabled({ timeout: 10_000 });
  await input.fill("How do we deploy?");
  await input.press("Enter");

  await expect(input).toHaveValue("");
  await expect(page.getByText("How do we deploy?")).toBeVisible();
  await expect(page.getByText("Use Railway.")).toBeVisible();
  // 两段之间的空行变成了两个段落
  await expect(page.getByText("Then set the key.")).toBeVisible();
});

test("history drawer opens and shows the empty state", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "History notes");
  await uploadDocument(request, kbId, "notes.md", "# Notes");
  await page.goto(`/kb/${kbId}`);
  await expect(page.getByRole("textbox", { name: "Question" })).toBeEnabled({ timeout: 10_000 });

  await page.getByRole("button", { name: "History" }).click();

  // 每次打开现取: 新知识库还没有问过
  await expect(page.getByText("Questions you ask will show up here.")).toBeVisible();
  await expect(page.getByText("0 questions")).toBeVisible();
});
