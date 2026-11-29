async (p, mark) => {
  // 换成自己的模型: 我的 → Model & usage → 看免费额度 → 选服务商和模型 → 粘贴 key (不点保存)
  await p.waitForTimeout(1200);
  mark("learn");
  await p.tap(p.getByRole("tab", { name: "Me" }));
  await p.waitForTimeout(2200);
  mark("me");
  await p.tap(p.getByRole("button", { name: /^Model & usage/ }).first());
  await p.waitForTimeout(3200);
  mark("model");
  await p.mouse.move(215, 600);
  for (let i = 0; i < 10; i++) { await p.mouse.wheel(0, 45); await p.waitForTimeout(40); }
  await p.waitForTimeout(1500);
  mark("own");
  await p.tap(p.getByRole("radio", { name: /OpenAI/ }));
  await p.waitForTimeout(1600);
  mark("provider");
  const key = p.getByPlaceholder("Paste your API key");
  await key.scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
  await p.tap(key);
  await p.keyboard.type("sk-proj-askfolio-demo-key-0000", { delay: 25 });
  await p.waitForTimeout(1500);
  mark("pasted");
  await p.waitForTimeout(1800);
}
