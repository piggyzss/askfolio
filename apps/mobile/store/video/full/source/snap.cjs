// 截一张手机网页预览的图 (看界面, 不录屏): node snap.cjs <route> <out.png> [actions.js]
const fs = require("fs");
const { chromium } = require(require.resolve("@playwright/test", { paths: ["/Users/doudou/work/askfolio/apps/web"] }));
(async () => {
  const [route, out, actions] = process.argv.slice(2);
  const acct = JSON.parse(fs.readFileSync("acct.json", "utf8"));
  const b = await chromium.launch({ channel: "chrome" });
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 1, locale: "en-US" });
  await ctx.addInitScript((t) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("askfolio.refresh_token", t); localStorage.setItem("askfolio.locale", "en");
      localStorage.setItem("askfolio.ai-consent", "3"); localStorage.setItem("askfolio.intro-seen", "1");
      sessionStorage.setItem("seeded", "1");
    }
  }, acct.refresh);
  await ctx.addInitScript({ path: __dirname + "/fakespeech.js" }); // 假语音识别 (见 fakespeech.js)
  const p = await ctx.newPage();
  await p.goto("http://localhost:8082" + route, { timeout: 90000 });
  await p.waitForTimeout(9000);
  if (actions) { try { await eval(fs.readFileSync(actions, "utf8"))(p, () => {}); } catch (e) { console.log("ACTION FAILED", e.message.split("\n")[0]); } }
  await p.screenshot({ path: out });
  acct.refresh = (await p.evaluate(() => localStorage.getItem("askfolio.refresh_token"))) || acct.refresh;
  fs.writeFileSync("acct.json", JSON.stringify(acct));
  await b.close();
})();
