/**
 * 编程题: 出一道 → 写错 → 运行测试 (本机沙箱真的跑) → 看到哪条没过和提示 → 改对 → 做对了.
 * e2e 用户出题走演示版 (后端 DemoCodingWriter: 固定一道回文题, 不调模型); 判题真的执行代码.
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser, uploadDocument, waitUntilReady } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

test("write code, run the tests in the sandbox, fix it", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Python notes");
  await uploadDocument(request, kbId, "strings.md", "# Strings\n\nReverse with `s[::-1]`.\n\n```python\nprint('abc'[::-1])\n```\n");
  await waitUntilReady(request, kbId);

  // 编程练习的入口在 Learn 标签最下面的「更多练法」 (以前在知识库标题旁)
  await page.goto(`/kb/${kbId}?tab=learn`);
  await page.getByRole("link", { name: /^Coding/ }).click();
  await page.getByRole("button", { name: "Give me an exercise" }).click();
  await expect(page).toHaveURL(/\/coding\/cod_/);
  await expect(page.getByText("is_palindrome('abba') → True")).toBeVisible();

  const editor = page.getByRole("textbox", { name: "code" });
  await editor.fill("def is_palindrome(s):\n    return s == s[::-1]\n");
  await page.getByRole("button", { name: "Run tests" }).click();
  await expect(page.getByText("4 / 5 tests passed")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Demo hint: think about upper and lower case.")).toBeVisible();

  await editor.fill("def is_palindrome(s):\n    s = s.lower()\n    return s == s[::-1]\n");
  await page.getByRole("button", { name: "Run tests" }).click();
  await expect(page.getByText("Solved")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Compare the lowercased string with its reverse.")).toBeVisible();
});
