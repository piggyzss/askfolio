// 完整版「Watch it stick」: 学习页 → 一份文档的各节等级 → 返回 → 学习报告
async (p, mark) => {
  await p.waitForTimeout(1500);
  mark("learn");
  await p.tap(p.getByRole("button", { name: /^How Language Models Work, / }));
  await p.waitForTimeout(3500);
  mark("doc");
  await p.waitForTimeout(2500);
  await p.goBack();
  await p.waitForTimeout(2000);
  mark("back");
  await p.tap(p.getByRole("button", { name: /^Study report/ }));
  await p.waitForTimeout(3500);
  mark("report");
  await p.mouse.move(215, 600);
  for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 150); await p.waitForTimeout(120); }
  await p.waitForTimeout(2500);
  mark("scrolled");
}
