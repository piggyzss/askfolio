// 完整版「Ask, and see the source」: 新的提问输入框 → 回答 (带角标) → 点出处看原文
async (p, mark) => {
  await p.waitForTimeout(1500);
  mark("askpage");
  await p.tap(p.getByPlaceholder(/Ask about/));
  await p.keyboard.type("Why do chatbots make things up?", { delay: 45 });
  await p.waitForTimeout(500);
  mark("send");
  await p.tap(p.getByRole("button", { name: "Send question" }));
  await p.getByRole("button", { name: /Copy/ }).first().waitFor({ timeout: 90000 });
  mark("answered");
  await p.waitForTimeout(2500);
  mark("tapsource");
  await p.tap(p.getByRole("button", { name: /^Source 1/ }).first());
  await p.waitForTimeout(4500);
  mark("source");
}
