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

test("a complex question shows the search steps above the answer", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Steps notes");
  await uploadDocument(request, kbId, "orders.md", "# Orders\n\nAn order is created, paid, shipped.");
  const step = (s: Record<string, unknown>) =>
    `event: step\ndata: ${JSON.stringify({ tool: null, target: "", passages: null, docs: null, sections: null, text: "", error: false, ...s })}\n\n`;
  const steps = [
    step({ kind: "plan", text: "Need: (1) the order states" }),
    step({ kind: "tool", tool: "search", target: "order states", passages: 3, docs: 1 }),
    step({ kind: "tool", tool: "get_outline", target: "orders.md", sections: 2 }),
    step({ kind: "tool", tool: "read_section", target: "Orders" }),
    step({ kind: "check", text: "Found all of it." }),
  ].join("");
  const sources = `event: sources\ndata: ${JSON.stringify({ items: [{ n: 1, doc_id: "d1", filename: "orders.md", char_start: 0, char_end: 10 }] })}\n\n`;
  await page.route("**/api/kb/*/ask", (route) =>
    route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: steps + sources + sse(["Created, paid, shipped [1]."]) }),
  );
  await page.goto(`/kb/${kbId}?tab=ask`);
  const input = page.getByRole("textbox", { name: "Question" });
  await expect(input).toBeEnabled({ timeout: 10_000 });
  await input.fill("List all the order states");
  await input.press("Enter");

  // 默认展开: 计划、三次查找 (带结果)、自查; 标题里是查了几步
  const box = page.getByRole("button", { name: "Search steps (3)" });
  await expect(box).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Need: (1) the order states")).toBeVisible();
  await expect(page.getByText("Search “order states”")).toBeVisible();
  await expect(page.getByText("3 passages · 1 doc")).toBeVisible();
  await expect(page.getByText("Open the outline of orders.md")).toBeVisible();
  await expect(page.getByText("Read “Orders”")).toBeVisible();
  await expect(page.getByText("Found all of it.")).toBeVisible();
  await expect(page.getByText("Created, paid, shipped")).toBeVisible();

  // 可以收起
  await box.click();
  await expect(box).toHaveAttribute("aria-expanded", "false");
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

  const tabs = page.getByRole("navigation", { name: "Library sections" });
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

test("a follow-up continues the conversation; New conversation starts over", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Ask notes");
  await uploadDocument(request, kbId, "notes.md", "# Retry\n\nRetries happen three times.");
  const bodies: { question: string; conversationId: string }[] = [];
  await page.route("**/api/kb/*/ask", (route) => {
    const body = route.request().postDataJSON() as { question: string; conversationId: string };
    bodies.push(body);
    // 第二问是追问: 后端把它改写成独立的问题再检索, sources 事件里带上 query
    const query = bodies.length === 2 ? "What is the default retry count?" : undefined;
    const sources = `event: sources\ndata: ${JSON.stringify({ items: [], ...(query ? { query } : {}) })}\n\n`;
    return route.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream" },
      body: sources + sse([bodies.length === 1 ? "They retry." : "Three times."]),
    });
  });
  await page.goto(`/kb/${kbId}`);
  const input = page.getByRole("textbox", { name: "Question" });
  await expect(input).toBeEnabled({ timeout: 10_000 });

  await input.fill("How do retries work?");
  await input.press("Enter");
  await expect(page.getByText("They retry.")).toBeVisible();
  await input.fill("And its default?");
  await input.press("Enter");

  // 上一问一答还在 (挪到上面), 新的回答下面; 改写后的问题显示在回答上方
  await expect(page.getByText("Three times.")).toBeVisible();
  await expect(page.getByText("How do retries work?")).toBeVisible();
  await expect(page.getByText("They retry.")).toBeVisible();
  await expect(page.getByText("Searched for “What is the default retry count?”")).toBeVisible();
  // 两问带的是同一个会话 id
  expect(bodies[0].conversationId).toMatch(/^[0-9a-f]{32}$/);
  expect(bodies[1].conversationId).toBe(bodies[0].conversationId);

  // 新对话: 前面的都清掉, 下一问换一个会话 id
  await page.getByRole("button", { name: "New conversation" }).click();
  await expect(page.getByText("They retry.")).toHaveCount(0);
  await input.fill("Something else");
  await input.press("Enter");
  await expect(page.getByText("Three times.")).toBeVisible(); // 第三次请求的假回答
  await expect(page.getByText("How do retries work?")).toHaveCount(0); // 上一段对话没有挪过来
  expect(bodies[2].conversationId).not.toBe(bodies[0].conversationId);
});
