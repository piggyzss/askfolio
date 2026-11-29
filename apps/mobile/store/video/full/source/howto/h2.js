async (p, mark) => {
  // 偏好: 学习页大方块右上角的小圆钮进来 → 回答长度 → 题型 → 每轮题数 → 追问 → 记忆; 最后演示第二个入口 (我的 → Preferences). 改过的都改回去
  await p.waitForTimeout(1200);
  mark("learn");
  await p.tap(p.getByRole("button", { name: "Question types" }).first());
  await p.waitForTimeout(2800);
  mark("prefs");
  await p.tap(p.getByRole("radio", { name: "Concise" })); await p.waitForTimeout(1600);
  await p.tap(p.getByRole("radio", { name: "Balanced" })); await p.waitForTimeout(1000);
  mark("types");
  await p.tap(p.getByRole("radio", { name: /Always Explain it/ }).or(p.getByRole("button", { name: /Always Explain it/ })).first()); await p.waitForTimeout(1600);
  await p.tap(p.getByRole("radio", { name: /Automatic/ }).or(p.getByRole("button", { name: /Automatic/ })).first()); await p.waitForTimeout(1200);
  mark("round");
  await p.tap(p.getByRole("radio", { name: "15", exact: true })); await p.waitForTimeout(1500);
  await p.tap(p.getByRole("radio", { name: "10", exact: true })); await p.waitForTimeout(1000);
  mark("follow");
  const fu = p.getByRole("radiogroup", { name: "Follow-up questions" });
  await p.tap(fu.getByRole("radio", { name: "Off" })); await p.waitForTimeout(1800);
  await p.tap(fu.getByRole("radio", { name: "On" })); await p.waitForTimeout(1000);
  mark("memory");
  await p.tap(p.getByRole("button", { name: "What Folio remembers" }));
  await p.waitForTimeout(3500);
  mark("memorypage");
  await p.tap(p.getByRole("button", { name: "Back" }).first()); await p.waitForTimeout(1500);
  await p.tap(p.getByRole("button", { name: "Back" }).first()); await p.waitForTimeout(1500);
  mark("second");
  await p.tap(p.getByRole("tab", { name: "Me" })); await p.waitForTimeout(2000);
  await p.tap(p.getByRole("button", { name: /^Preferences/ }).first()); await p.waitForTimeout(2500);
  mark("end2");
}
