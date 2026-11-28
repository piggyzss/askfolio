/**
 * Learn 标签, 接着真的后端跑 (docs/learn-loop.md). 每一层只回答一个问题:
 *   首页 (我现在该练什么) → 文档页 (学到哪了) → 章节抽屉 (掌握得怎样, 答过的题) → 一轮 (一次一道题) → 收获
 *
 * 出题和批改: e2e 测试用户在开发环境里用演示版 (services/api/app/modules/learn/graph/demo.py), 不调模型, 结果固定:
 *   每节取第一句做材料; 快速检查的正确选项就是那一句; 用自己的话讲, 写够 20 个字算讲全, 不够就追问一次;
 *   闪卡正面是节名, 背面是那一句.
 * 文档是真的上传, 真的切节 (按标题分成 Topic 0 / 1 / 2 三节).
 */

import { expect, type Page, test } from "@playwright/test";
import { API_URL, createKnowledgeBase, headers, resetUser, uploadDocument, waitUntilReady } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

// 三节, 每节第一句是 "Topic N is explained here in one clear sentence." (够长, 才会按标题分节)
const GUIDE =
  "# Guide\n\n" +
  [0, 1, 2]
    .map((i) => `## Topic ${i}\n\nTopic ${i} is explained here in one clear sentence. ${"More words. ".repeat(40)}\n\n`)
    .join("");
const point = (i: number) => `Topic ${i} is explained here in one clear sentence.`;

/** 一个有一份就绪文档的知识库, 打开它的 Learn 标签 */
async function openLearn(page: Page, request: Parameters<typeof createKnowledgeBase>[0]): Promise<string> {
  const kbId = await createKnowledgeBase(request, "Learn notes");
  await uploadDocument(request, kbId, "guide.md", GUIDE);
  await waitUntilReady(request, kbId);
  await page.goto(`/kb/${kbId}?tab=learn`);
  return kbId;
}

/** 题型设置在设置页 (Preferences → Learn, 每个人一份): Learn 首页的齿轮跳过去, 选好再回来 */
async function alwaysUse(page: Page, option: "Always Explain it" | "Always Flashcards" | "Always Quick check") {
  const back = page.url();
  await page.getByRole("button", { name: "Question types" }).click();
  await expect(page).toHaveURL(/\/settings\?tab=preferences#learn$/);
  await page.getByRole("radio", { name: new RegExp(option) }).click();
  await expect(page.getByText("Saved. Applies from your next round.")).toBeVisible();
  await page.goto(back);
}

/** 答一道快速检查 (选正确的那一句), 看完讲解去下一题 */
async function answerRight(page: Page, topic: number, next = "Next question") {
  await page.getByRole("radio", { name: point(topic) }).click();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Nice, that's it.")).toBeVisible();
  await page.getByRole("button", { name: next }).click();
}

test("Next up starts a round; a quick check is graded by the server", async ({ page, request }) => {
  await openLearn(page, request);

  // 首页的主角: 一节都没练过 → Next up 是第一节
  await expect(page.getByText("Next up")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Topic 0" })).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await expect(page.getByText("Which of these comes from “Topic 0”?")).toBeVisible();
  await expect(page.getByText("1 / 10")).toBeVisible();
  // 选错: 正确答案标出来, 讲解带原文出处
  await page.getByRole("radio", { name: "None of the above." }).click();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Not quite. Here's the idea:")).toBeVisible();
  await expect(page.getByText(`The section says: ${point(0)}`)).toBeVisible();
  // 点出处: 文档抽屉打开排好版的 Preview, 那一句框在引用卡片里; Indexed 里也标亮; 关掉还停在这一题的讲解上
  await page.getByRole("link", { name: /guide\.md/ }).click();
  const guide = page.getByRole("dialog", { name: "guide.md" });
  await expect(guide.getByTestId("cited")).toContainText(point(0));
  await guide.getByRole("radio", { name: "Indexed" }).click();
  await expect(guide.locator("mark")).toHaveText(point(0));
  await page.getByRole("dialog", { name: "guide.md" }).getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByText("2 / 10")).toBeVisible();
});

test("an unfinished round comes back as Continue, even after reloading", async ({ page, request }) => {
  await openLearn(page, request);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await answerRight(page, 0);
  await expect(page.getByText("2 / 10")).toBeVisible();

  // 关掉, 刷新: 状态在后端, Continue 回到第 2 题
  await page.getByRole("button", { name: "End this round" }).click();
  await page.reload();
  await expect(page.getByText(/^Unfinished · /)).toBeVisible();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("2 / 10")).toBeVisible();
});

test("explain it: a short answer gets one follow-up", async ({ page, request }) => {
  await openLearn(page, request);
  await alwaysUse(page, "Always Explain it");
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await expect(page.getByText("In your own words, what does “Topic 0” say?")).toBeVisible();
  await page.getByRole("textbox", { name: "Your answer" }).fill("short");
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByText("What is the main point of this section?")).toBeVisible();

  await page.getByRole("textbox", { name: "Your answer to the follow-up" }).fill("It explains the first topic clearly.");
  await page.getByRole("button", { name: "Answer", exact: true }).click();
  await expect(page.getByText(`The section says: ${point(0)}`)).toBeVisible();
});

test("explain it: with follow-up questions turned off, a short answer shows what was missed right away", async ({ page, request }) => {
  await openLearn(page, request);
  await alwaysUse(page, "Always Explain it");
  // 追问开关第一版不在设置页显示 (@askfolio/core/learn 的 FOLLOW_UP_SWITCH_ENABLED), 后端照常支持: 直接调接口关掉
  const back = page.url();
  await page.goto("/settings?tab=preferences");
  await expect(page.getByRole("radiogroup", { name: "Question types" })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Follow-up questions" })).toHaveCount(0);
  await request.put(`${API_URL}/me/learn-settings`, { headers: headers(), data: { follow_up: false } });
  await page.goto(back);

  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("textbox", { name: "Your answer" }).fill("short");
  await page.getByRole("button", { name: "Submit" }).click();
  // 没有追问框, 直接是讲解和原文
  await expect(page.getByText(`The section says: ${point(0)}`)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Your answer to the follow-up" })).toBeHidden();
});

test("question type and round size come from settings; flashcards show their back", async ({ page, request }) => {
  await openLearn(page, request);
  await alwaysUse(page, "Always Flashcards");
  // 每轮题数也在设置页: 改成 5 道
  await page.goto("/settings?tab=preferences");
  await page.getByRole("radio", { name: "5", exact: true }).click();
  await expect(page.getByText("About 4 minutes. Applies from your next round.")).toBeVisible();
  await expect(page.getByText("Saved. Applies from your next round.")).toBeVisible();
  // 存在后端 (每个人一份, 所有知识库通用): 换一个新知识库也是闪卡, 一轮 5 道
  await openLearn(page, request);
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await page.getByRole("button", { name: "Show the answer" }).click();
  await expect(page.getByText(point(0)).first()).toBeVisible();
  await page.getByRole("button", { name: "Knew it" }).click();
  await expect(page.getByText(/2 \/ 5/).first()).toBeVisible();
});

test("a whole round ends with what you picked up, and the section's state moves", async ({ page, request }) => {
  await openLearn(page, request);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  // 练的是一节 (Topic 0): 10 道题都出自它
  for (let i = 0; i < 9; i++) await answerRight(page, 0);
  await answerRight(page, 0, "See what you picked up");

  // 全对通关: 先弹庆祝卡 (彩蛋动图), 点按钮收起来再看收获
  const celebrate = page.getByRole("dialog", { name: "Perfect round!" });
  await expect(celebrate).toBeVisible();
  await expect(celebrate.getByRole("img", { name: "Folio celebrating" })).toBeVisible();
  await celebrate.getByRole("button", { name: "See what you picked up" }).click();
  await expect(celebrate).toBeHidden();

  await expect(page.getByRole("heading", { name: "What you picked up" })).toBeVisible();
  await expect(page.getByText(point(0)).first()).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();

  // 首页: 这一节熟了, Next up 换成下一节
  await expect(page.getByRole("heading", { name: "Topic 1" })).toBeVisible();
});

test("a finished round under 60% is Needs review, and the section offers Try again", async ({ page, request }) => {
  await openLearn(page, request);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  // 10 道全选错: 正确率 0%, 不及格
  for (let i = 0; i < 10; i++) {
    await page.getByRole("radio", { name: "None of the above." }).click();
    await page.getByRole("button", { name: "Check answer" }).click();
    await page.getByRole("button", { name: i < 9 ? "Next question" : "See what you picked up" }).click();
  }
  await expect(page.getByRole("heading", { name: "What you picked up" })).toBeVisible();
  await expect(page.getByText("Needs review").first()).toBeVisible(); // New → Needs review
  await page.getByRole("button", { name: "Done" }).click();

  // 首页: 还是这一节 (没熟), 但它做完过一轮: 按钮是 Try again
  await expect(page.getByRole("heading", { name: "Topic 0" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^guide/ }).click();
  await expect(page.getByText("0 of 3 sections known · 1 need review")).toBeVisible();
});

test("document page and section drawer: real sections, the state, past questions", async ({ page, request }) => {
  await openLearn(page, request);
  await page.getByRole("button", { name: /^guide/ }).click();
  await expect(page.getByText("Not started · 3 sections")).toBeVisible();

  await page.getByRole("button", { name: /Topic 1/ }).first().click();
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByText("Not practiced yet")).toBeVisible();
  await expect(drawer.getByText("Nothing yet. Questions you answer on this section will show up here.")).toBeVisible();
});

test("a source opens the document over the section drawer, with the quoted sentence highlighted", async ({ page, request }) => {
  await openLearn(page, request);
  // 先答一题 (Topic 0), 它就出现在这一节的 "答过的题" 里
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await answerRight(page, 0);
  await page.getByRole("button", { name: "End this round" }).click();
  await page.getByRole("button", { name: /^guide/ }).click();
  await page.getByRole("button", { name: /Topic 0/ }).first().click();

  const sectionDrawer = page.getByRole("dialog", { name: "Topic 0" });
  await sectionDrawer.getByText("Which of these comes from “Topic 0”?").click();
  await sectionDrawer.getByRole("link", { name: /guide\.md/ }).click();

  // 文档抽屉盖在章节抽屉上面: 框出来的正是出处那一句
  const docDrawer = page.getByRole("dialog", { name: "guide.md" });
  await expect(docDrawer.getByTestId("cited")).toContainText(point(0));
  // 关掉文档: 章节抽屉还在
  await docDrawer.getByRole("button", { name: "Close" }).click();
  await expect(docDrawer).toBeHidden();
  await expect(sectionDrawer.getByText("Which of these comes from “Topic 0”?")).toBeVisible();
});

test("without documents, Learn says why and points to Documents", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Empty notes");
  await page.goto(`/kb/${kbId}?tab=learn`);

  await expect(page.getByRole("heading", { name: "Learning starts with your documents" })).toBeVisible();
  await page.getByRole("link", { name: "Upload a file" }).click();
  await expect(page).toHaveURL(/\?tab=documents$/);
});

test("switching tabs keeps a Learn round where it was, without asking the server for the page", async ({ page, request }) => {
  const kbId = await openLearn(page, request);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await answerRight(page, 0);

  // 换标签只在浏览器里换显示: 不再向服务端要这一页 (Next 的软导航会带着 RSC 请求头来取页面)
  const pageRequests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes(`/kb/${kbId}`) && r.headers()["rsc"]) pageRequests.push(r.url());
  });
  await expect(page.getByText("2 / 10")).toBeVisible();

  const tabs = page.getByRole("navigation", { name: "Library sections" });
  await tabs.getByRole("link", { name: "Documents" }).click();
  await expect(page).toHaveURL(/\?tab=documents$/);
  await tabs.getByRole("link", { name: "Learn" }).click();
  await expect(page.getByText("2 / 10")).toBeVisible();
  await expect(page).toHaveURL(/\?tab=learn$/);
  expect(pageRequests).toEqual([]);
});

test("Ask about this carries the point over to Ask's question box", async ({ page, request }) => {
  await openLearn(page, request);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("radio", { name: point(0) }).click();
  await page.getByRole("button", { name: "Check answer" }).click();
  await page.getByRole("link", { name: "Ask about this" }).click();

  await expect(page.getByRole("textbox", { name: "Question" })).toHaveValue(`Can you explain more about this: ${point(0)}`);
});
