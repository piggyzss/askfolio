/**
 * 自适应辅导 (docs/ideas/agent/adaptive-tutor.md): 学习报告 →「按这份报告练一轮」→ 每一步由模型决定 → 收尾, 新报告.
 *
 * e2e 测试用户用演示版 (services/api/app/modules/learn/graph/demo.py), 不调模型, 决定按固定规则走:
 *   第一个还在练的目标出一道快速检查 (正确选项是这一节的第一句), Folio 说 "Practicing “节名”.";
 *   这个目标最近两道都错了、还没讲过 → 先讲一讲.
 * 练熟 = 连续答对 2 道, 而且这一轮在这一节的正确率到 60% (错错对对是 50%, 还要再对一道).
 */

import { expect, type Page, test } from "@playwright/test";
import { createKnowledgeBase, resetUser, uploadDocument, waitUntilReady } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

// 三节 (Topic 0 / 1 / 2), 每节第一句是 "Topic N is explained here in one clear sentence."
const GUIDE =
  "# Guide\n\n" +
  [0, 1, 2]
    .map((i) => `## Topic ${i}\n\nTopic ${i} is explained here in one clear sentence. ${"More words. ".repeat(40)}\n\n`)
    .join("");
const point = (i: number) => `Topic ${i} is explained here in one clear sentence.`;

/** 答一道快速检查, 看完讲解点下一题 (下一题可能还在后台准备, 等它出来由下一次调用检查) */
async function answer(page: Page, topic: number, right: boolean) {
  await expect(page.getByText(`Which of these comes from “Topic ${topic}”?`)).toBeVisible();
  await page.getByRole("radio", { name: right ? point(topic) : "None of the above." }).click();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText(right ? "Nice, that's it." : "Not quite. Here's the idea:")).toBeVisible();
  await page.getByRole("button", { name: "Next question" }).click();
}

const goal = (page: Page, topic: number) => page.getByTestId("goal").filter({ hasText: `Topic ${topic}` });

test("practice from a study report: the next step follows each answer, then a new report", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Adaptive notes");
  await uploadDocument(request, kbId, "guide.md", GUIDE);
  await waitUntilReady(request, kbId);

  // 报告: 三节都没练过, 都在「下一步」里; 入口在这一块的标题旁边
  await page.goto(`/kb/${kbId}/report`);
  await page.getByRole("button", { name: "Generate report" }).click();
  await page.getByRole("link", { name: "Practice with this report" }).click();

  // 一轮: 目标条代替题号, Folio 说为什么出这道题
  await expect(page.getByText("Practice from your report")).toBeVisible();
  await expect(page.getByTestId("goal")).toHaveCount(3);
  await expect(page.getByTestId("tutor-note")).toHaveText("Practicing “Topic 0”.");
  await expect(page).not.toHaveURL(/report=/); // 刷新不会再开一轮

  // 连错两次 → 先讲一讲 (讲解卡带原文出处), 懂了再接着考
  await answer(page, 0, false);
  await answer(page, 0, false);
  const lesson = page.getByTestId("lesson");
  await expect(lesson).toContainText("A short explanation first · Topic 0");
  await expect(lesson.locator("mark")).toHaveText(point(0));
  await page.getByRole("button", { name: "Got it, continue" }).click();

  // 错错对对只有 50%: 还在练; 再对一道才练熟, 换到下一个目标
  await answer(page, 0, true);
  await answer(page, 0, true);
  await expect(goal(page, 0)).toHaveAttribute("data-status", "practicing");
  await answer(page, 0, true);
  await expect(goal(page, 1)).toHaveAttribute("data-status", "practicing");
  await expect(goal(page, 0)).toHaveAttribute("data-status", "known");

  for (const topic of [1, 1, 2, 2]) await answer(page, topic, true);

  // 都练熟了: 收获页写目标结果, 新报告已经生成
  await expect(page.getByText("What you picked up")).toBeVisible();
  await expect(page.getByText("Goals: 3 of 3 got it.")).toBeVisible();
  await page.getByRole("link", { name: "See the updated report" }).click();
  await expect(page.getByText(/Since your last report: \+3 practiced, \+3 known\./)).toBeVisible();
});
