// 「多端」那段的截图: iPhone / iPad 的学习页 (浅色、深色) + 网站的扫码登录页. node shots.cjs <输出目录>
const fs = require("fs");
const { chromium } = require(require.resolve("@playwright/test", { paths: ["/Users/doudou/work/askfolio/apps/web"] }));
(async () => {
  const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ channel: "chrome" });
  const shoot = async (name, vw, vh, dark) => {
    const acct = JSON.parse(fs.readFileSync("acct.json", "utf8"));
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, locale: "en-US" });
    await ctx.addInitScript((t) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("askfolio.refresh_token", t); localStorage.setItem("askfolio.locale", "en"); localStorage.setItem("askfolio.ai-consent", "3"); localStorage.setItem("askfolio.intro-seen", "1"); sessionStorage.setItem("seeded", "1"); } }, acct.refresh);
    const p = await ctx.newPage();
    await p.goto("http://localhost:8082/learn", { timeout: 90000 }); await p.waitForTimeout(8000);
    if (dark) { await p.getByRole("button", { name: "Switch to dark" }).click(); await p.waitForTimeout(6000); }
    await p.screenshot({ path: `${out}/${name}.png` });
    if (dark) { await p.getByRole("button", { name: /Switch to light/ }).click().catch(() => {}); await p.waitForTimeout(800); }
    acct.refresh = (await p.evaluate(() => localStorage.getItem("askfolio.refresh_token"))) || acct.refresh;
    fs.writeFileSync("acct.json", JSON.stringify(acct));
    await ctx.close();
  };
  await shoot("phone-learn", 430, 932, false);
  await shoot("phone-learn-dark", 430, 932, true);
  await shoot("pad-learn", 1032, 1376, false);
  await shoot("pad-learn-dark", 1032, 1376, true);
  // 网站: 没登录时的登录页 (扫码登录), 线上的 askfolio.net
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "en-US" });
  const p = await ctx.newPage(); await p.goto("https://askfolio.net/login"); await p.waitForTimeout(4000);
  await p.screenshot({ path: `${out}/web-login.png` });
  await b.close();
})();
