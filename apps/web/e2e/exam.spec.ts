/**
 * 模拟卷 (按样卷出题): 选样卷 → 读格式 → 出卷 → 作答 → 交卷看分数.
 * e2e 用户走演示版 (后端 DemoExamWriter): 不调模型, 格式固定 (选择 2 道 × 5 分 + 简答 1 道 × 10 分), 简答给一半分.
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser, uploadDocument, waitUntilReady } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetUser(request);
});

test("sample paper to a scored mock exam", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Biology");
  await uploadDocument(request, kbId, "midterm.md", "# Midterm\n\nPart I Multiple choice\n1. Which ...");
  await uploadDocument(
    request,
    kbId,
    "notes.md",
    "# Cells\n\nThe mitochondrion produces most of the energy of the cell as ATP, and ribosomes build proteins.\n",
  );
  await waitUntilReady(request, kbId);

  await page.goto(`/kb/${kbId}/exam`);
  await page.getByLabel("Sample paper").click();
  await page.getByRole("option", { name: "midterm.md" }).click();
  await page.getByRole("button", { name: "Read the format" }).click();
  await expect(page.getByText("Left out (can’t be done here): Listening")).toBeVisible();
  await expect(page.getByText("3 questions · 20 points")).toBeVisible();

  await page.getByRole("button", { name: "Write the exam" }).click();
  await expect(page).toHaveURL(/\/exam\/exm_/);
  await expect(page.getByRole("timer")).toContainText("left");

  // 两道选择都选 A (演示版答案是 A), 简答随便写
  // 点卡片 (label) 而不是 check() 里面的 radio: radio 是视觉上隐藏的 (sr-only), check() 会一直等它「可见」直到超时
  for (const group of await page.getByRole("radiogroup").all()) {
    await group.locator("label").first().click();
    await expect(group.getByRole("radio").first()).toBeChecked();
  }
  await page.getByLabel("Your answer").fill("Mitochondria make energy.");
  await page.getByRole("button", { name: "Submit" }).click();

  await expect(page.getByText("15 / 20")).toBeVisible();
  await expect(page.getByText("Demo grading: half marks.")).toBeVisible();

  // 回到列表: 做过的卷子带分数
  await page.getByRole("link", { name: "New exam" }).click();
  await expect(page.getByRole("link", { name: /Demo exam/ })).toContainText("15 / 20");
});
