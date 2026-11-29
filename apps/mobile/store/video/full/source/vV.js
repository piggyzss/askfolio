// 新加的「语音」: 提问页点麦克风, 边说边出字 (录屏用 fakespeech.js 代替真的说话), 发送, 回答出来
async (p, mark) => {
  await p.evaluate(() => { window.__SAY = "How does a chatbot pick the next word?"; window.__SAY_STEP = 300; });
  await p.waitForTimeout(1200);
  const fresh = p.getByRole("button", { name: /^New/ }).first();
  if (await fresh.isVisible().catch(() => false)) { await p.tap(fresh); await p.waitForTimeout(1500); }
  mark("askpage");
  await p.tap(p.getByRole("button", { name: "Say your question" }));
  mark("mic");
  await p.waitForTimeout(5000);
  mark("heard");
  await p.waitForTimeout(1500);
  await p.tap(p.getByRole("button", { name: "Send question" }));
  mark("send");
  await p.getByRole("button", { name: /Copy/ }).first().waitFor({ timeout: 90000 });
  mark("answered");
  await p.waitForTimeout(2500);
}
