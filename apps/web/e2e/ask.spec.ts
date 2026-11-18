/**
 * 提问: 输入问题 → 问题显示成气泡, 输入框清空 → 回答流式出现.
 * 不调真模型: 拦下浏览器发给 /api/kb/{id}/ask 的请求, 直接回一段假的 SSE (和后端的事件格式一样).
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser, uploadDocument, waitUntilReady } from "./helpers";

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

  // Ask → Learn: 就这一问开一轮
  await page.getByRole("link", { name: "Quiz me on this" }).click();
  await expect(page).toHaveURL(/tab=learn&quiz=How(\+|%20)do(\+|%20)we(\+|%20)deploy/);
  await expect(page.getByText("From your question")).toBeVisible();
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

test("switching away while an answer streams keeps it, and the box keeps its height", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Switch notes");
  await uploadDocument(request, kbId, "notes.md", "# Deploy\n\nUse Railway.");
  // 回答慢慢来: 先给一段, 过一会儿才给完 (切走的时候还在生成)
  await page.route("**/api/kb/*/ask", async (route) => {
    await new Promise((r) => setTimeout(r, 800));
    await route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: sse(["Use ", "Railway."]) });
  });
  await page.goto(`/kb/${kbId}?tab=ask`);
  const input = page.getByRole("textbox", { name: "Question" });
  await expect(input).toBeEnabled({ timeout: 10_000 });
  await input.fill("How do we deploy?");
  await input.press("Enter");

  const tabs = page.getByRole("navigation", { name: "Knowledge base sections" });
  await tabs.getByRole("link", { name: "Learn" }).click();
  await page.waitForTimeout(1200);
  await tabs.getByRole("link", { name: "Ask" }).click();

  // 回来时回答完整, 输入框还是正常高度 (隐藏时没被量成 0)
  await expect(page.getByText("Use Railway.")).toBeVisible();
  const height = await input.evaluate((el) => el.getBoundingClientRect().height);
  expect(height).toBeGreaterThan(20);
});

test("suggested questions come from the documents, and a click fills the question box", async ({ page, request }) => {
  // 建议问题在文档索引时生成; e2e 测试用户在开发环境里拿到固定的几道 ("What does “<节名>” say?"), 不调模型
  const kbId = await createKnowledgeBase(request, "Suggestions");
  const guide = "# Guide\n\n" + [0, 1, 2].map((i) => `## Topic ${i}\n\n${"Words here. ".repeat(60)}\n\n`).join("");
  await uploadDocument(request, kbId, "guide.md", guide);
  await waitUntilReady(request, kbId);
  await page.goto(`/kb/${kbId}?tab=ask`);

  const chip = page.getByRole("button", { name: "What does “Topic 0” say?" });
  await expect(chip).toBeVisible();
  await expect(page.getByRole("button", { name: "Summarize these documents" })).toHaveCount(0); // 不再是通用的那几句
  await chip.click();
  await expect(page.getByRole("textbox", { name: "Question" })).toHaveValue("What does “Topic 0” say?");
});
