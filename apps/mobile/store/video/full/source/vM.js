// 新加的「Folio 会记住你」: 我的 → Preferences → What Folio remembers
async (p, mark) => {
  await p.waitForTimeout(1500);
  mark("me");
  await p.tap(p.getByRole("button", { name: /^Preferences/ }));
  await p.waitForTimeout(2500);
  mark("prefs");
  await p.mouse.move(215, 600);
  for (let i = 0; i < 8; i++) { await p.mouse.wheel(0, 150); await p.waitForTimeout(120); }
  await p.waitForTimeout(1500);
  mark("scrolled");
  await p.tap(p.getByRole("button", { name: /^What Folio remembers/ }));
  await p.waitForTimeout(3500);
  mark("memory");
  await p.waitForTimeout(2000);
}
