/**
 * 间隔重复复习: 没有到期的卡片时, 复习页说「都复习完了」, 首页不显示「今天」.
 * 有到期卡片时的作答 (选择题按对错评分、闪卡自评、排下次) 在后端 tests/test_review_and_today.py;
 * 要在 e2e 里有到期的卡, 得先做一轮练习再等几分钟, 太慢.
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

test("nothing due: the review page says so and home shows no Today card", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Review notes");
  await page.goto(`/kb/${kbId}/review`);
  await expect(page.getByRole("heading", { name: "Review" })).toBeVisible();
  await expect(page.getByText("All caught up")).toBeVisible();
  await expect(page.getByText("Nothing is due right now.")).toBeVisible();

  await page.goto("/");
  await expect(page.getByText(/cards? to review/)).toHaveCount(0);
});
