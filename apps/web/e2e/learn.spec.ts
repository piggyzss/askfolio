/**
 * Learn 标签 (现在是假数据). 每一层只回答一个问题:
 *   首页 (我现在该练什么) → 文档页 (学到哪了) → 章节抽屉 (掌握得怎样, 答过的题) → 一轮 (一次一道题)
 * 章节抽屉只用来看; 开练在目录那一行的编号位置 (悬停变成小三角), 手机上在抽屉底部.
 * 题型由系统按章节的掌握程度安排, 一轮里随时能换; 首页角落可以固定一种.
 * 有就绪的文档才能学, 没有时是空状态.
 */

import { expect, type Page, test } from "@playwright/test";
import { createKnowledgeBase, resetUser, uploadDocument, waitUntilReady } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

/** 一个有一份就绪文档的知识库 (Learn 才有东西可学), 打开它的 Learn 标签 */
async function openLearn(page: Page, request: Parameters<typeof createKnowledgeBase>[0]): Promise<string> {
  const kbId = await createKnowledgeBase(request, "Learn notes");
  await uploadDocument(request, kbId, "hooks.md", "# Hooks\n\nuseState and useEffect.");
  await waitUntilReady(request, kbId);
  await page.goto(`/kb/${kbId}?tab=learn`);
  return kbId;
}

/** 题型那一行平时收起: 点 "Change" 展开三张选项卡片, 选一个 */
async function pickType(page: Page, name: RegExp) {
  await page.getByRole("button", { name: /Change$/ }).click();
  await page.getByRole("radiogroup", { name: "Question type" }).getByRole("radio", { name }).click();
}

test("home has one main action: Continue resumes the unfinished round, then Next up takes over", async ({
  page,
  request,
}) => {
  await openLearn(page, request);

  await expect(page.getByText(/^Unfinished/)).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Question 2")).toBeVisible();
  // 一轮 10 题: 从第 2 题接着做, 剩下 9 题都跳过
  for (let i = 2; i <= 10; i++) await page.getByRole("button", { name: /^Skip|I'm not sure/ }).click();
  await expect(page.getByRole("heading", { name: "What you picked up" })).toBeVisible();

  // 做完以后没有 "没做完的一轮" 了: 首页的主角换成 Next up
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Next up")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue", exact: true })).toHaveCount(0);
});

test("question type is picked automatically and can be switched inside a round", async ({ page, request }) => {
  await openLearn(page, request);

  // 混合练习: 第一题出自一节还在学的 (useEffect and cleanup) → 自动选 "Explain it"
  await page.getByRole("button", { name: "or mix questions from all your documents" }).click();
  const typeRow = page.getByRole("button", { name: /Change$/ });
  await expect(typeRow).toContainText("Explain it");
  await expect(typeRow).toContainText("auto");
  await expect(typeRow).toContainText("Picked because you're still learning this");
  await expect(page.getByText("React handbook · useEffect and cleanup")).toBeVisible();

  // 换成 Quick check: 这一轮剩下的题都用它
  await pickType(page, /^Quick check/);
  await page.getByRole("radio", { name: /Before the effect re-runs/ }).click();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Nice, that's it.")).toBeVisible();
  await expect(page.locator("mark", { hasText: "call your cleanup function" })).toBeVisible();
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByRole("button", { name: /Change$/ })).toContainText("Quick checkYour pick for the rest of this round");
  await expect(page.getByRole("button", { name: "Check answer" })).toBeVisible();
});

test("explain it: one follow-up on the missing point", async ({ page, request }) => {
  await openLearn(page, request);

  // 文档页 → 悬停那一节, 点编号位置的小三角: 这一节还在学, 自动是 Explain it
  await page.getByRole("button", { name: /^React handbook/ }).click();
  await page.getByRole("button", { name: /^04/ }).hover();
  await page.getByRole("button", { name: "Practice Dependency arrays" }).click();
  await page.getByLabel("Your answer", { exact: true }).fill("State is matched by position.");
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByText("One thing missing")).toBeVisible();
  await page.getByLabel("Your answer to the follow-up").fill("The next hook reads the wrong state.");
  await page.getByRole("button", { name: "Answer" }).click();
  await expect(page.getByText("That's the missing piece.")).toBeVisible();
});

test("a fixed question type from the corner setting: always flashcards", async ({ page, request }) => {
  await openLearn(page, request);

  // 齿轮 → 题型弹窗 → 选 "总是闪卡", 弹窗关上
  await page.getByRole("button", { name: "Question types" }).click();
  await page.getByRole("radio", { name: /Always Flashcards/ }).click();
  await expect(page.getByRole("dialog", { name: "Question types" })).toBeHidden();

  await page.getByRole("button", { name: /^System design notes/ }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  // 固定了题型: 没有 "auto" 标记, 下面写着这是你的默认
  await expect(page.getByText("Your default, set on the Learn home")).toBeVisible();
  // 每张: 先翻面 (翻过来才有出处和自评), 再说记得怎么样
  for (const rating of ["Knew it", "Almost", "Knew it", "Knew it", "Knew it", "Knew it", "Knew it", "Knew it", "Knew it", "Knew it"]) {
    await page.getByRole("button", { name: "Show the answer" }).click();
    await expect(page.getByText("From your documents", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: rating }).click();
  }
  await expect(page.getByRole("heading", { name: "What you picked up" })).toBeVisible();
  await expect(page.getByText("Worth another look:")).toHaveCount(1);
});

test("document page: progress in words, Next up by the rule, searchable contents", async ({ page, request }) => {
  await openLearn(page, request);

  // React handbook 有没做完的一轮: Next up 就是它
  await page.getByRole("button", { name: /^React handbook/ }).click();
  await expect(page.getByText("3 of 12 sections known · 3 learning")).toBeVisible();
  await expect(page.getByText("Unfinished")).toBeVisible();

  // 别的文档: 按顺序第一个还没熟的节
  await page.getByRole("button", { name: "All documents" }).click();
  await page.getByRole("button", { name: /^System design notes/ }).click();
  await expect(page.getByText("Next up")).toBeVisible();
  // 带着和目录里一样的编号
  await expect(page.locator("section").getByText(/^\s*\d{2}\s*Caching$/)).toBeVisible();

  await page.getByLabel("Find a section").fill("limit");
  await expect(page.getByText("1 of 10 sections match")).toBeVisible();
  await expect(page.locator("mark", { hasText: "limit" })).toBeVisible();
});

test("section drawer: why it has its state, the section text, past questions, and paging", async ({ page, request }) => {
  await openLearn(page, request);

  await page.getByRole("button", { name: /^React handbook/ }).click();
  await page.getByRole("button", { name: /^03/ }).click();
  const drawer = page.getByRole("dialog", { name: "useEffect and cleanup" });
  await expect(drawer.getByText("2 of 3 right last time · Nov 14")).toBeVisible();
  await expect(drawer.getByText(/Effects let you synchronize a component/)).toBeVisible();
  // 只看, 不开练 (桌面上开练在目录那一行)
  await expect(drawer.getByRole("button", { name: "Practice this section" })).toBeHidden();

  // 原文在原地展开整节
  await drawer.getByRole("button", { name: "Read the whole section" }).click();
  await expect(drawer.getByText(/return a cleanup function from your Effect/)).toBeVisible();

  // 答过的题: 点开看当时的讲解和出处
  await drawer.getByText("When does React run the cleanup function returned from useEffect?").click();
  await expect(drawer.locator("details[open] mark", { hasText: "call your cleanup function" })).toBeVisible();

  // 下一节: 还没练过, 没有答过的题
  await drawer.getByRole("button", { name: "Next section" }).click();
  await page.getByRole("dialog", { name: "Dependency arrays" }).getByRole("button", { name: "Next section" }).click();
  await expect(page.getByRole("dialog", { name: "Custom hooks" }).getByText("Nothing yet.")).toBeVisible();

  // 关上: 回到目录
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("Sections", { exact: true })).toBeVisible();
});

test("on a phone the section drawer has the Practice button", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLearn(page, request);

  await page.getByRole("button", { name: /^React handbook/ }).click();
  await page.getByRole("button", { name: /^03/ }).click();
  // 没做完的那一轮就在这一节: 是 Continue
  await page.getByRole("dialog", { name: "useEffect and cleanup" }).getByRole("button", { name: "Continue · 2/10" }).click();
  await expect(page.getByText("2 / 10")).toBeVisible();
});

test("without documents, Learn says why and points to Documents", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Empty notes");
  await page.goto(`/kb/${kbId}?tab=learn`);

  await expect(page.getByRole("heading", { name: "Learning starts with your documents" })).toBeVisible();
  await page.getByRole("link", { name: "Upload a file" }).click();
  await expect(page).toHaveURL(/\?tab=documents$/);
});

test("switching tabs keeps a Learn round where it was, without asking the server", async ({ page, request }) => {
  const kbId = await openLearn(page, request);
  await page.getByRole("button", { name: "Continue" }).click();

  // 换标签只在浏览器里换显示: 不再向服务端要这一页 (Next 的软导航会带着 RSC 请求头来取页面)
  const pageRequests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes(`/kb/${kbId}`) && r.headers()["rsc"]) pageRequests.push(r.url());
  });
  await expect(page.getByText("2 / 10")).toBeVisible();

  const tabs = page.getByRole("navigation", { name: "Knowledge base sections" });
  await tabs.getByRole("link", { name: "Documents" }).click();
  await expect(page).toHaveURL(/\?tab=documents$/);
  await tabs.getByRole("link", { name: "Learn" }).click();
  await expect(page.getByText("2 / 10")).toBeVisible();
  await expect(page).toHaveURL(/\?tab=learn$/);
  expect(pageRequests).toEqual([]);
});

test("Ask about this carries the point over to Ask's question box", async ({ page, request }) => {
  await openLearn(page, request);

  await page.getByRole("button", { name: "or mix questions from all your documents" }).click();
  await pickType(page, /^Quick check/);
  await page.getByRole("radio", { name: /Before the effect re-runs/ }).click();
  await page.getByRole("button", { name: "Check answer" }).click();
  await page.getByRole("link", { name: "Ask about this" }).click();

  await expect(page.getByRole("textbox", { name: "Question" })).toHaveValue(/^Can you explain more about this: Cleanup runs/);
});
