// 录一段 App 操作: node rec.cjs <actions.js> <outdir> [start-route]
// 浏览器的录屏接口 (CDP screencast) 按两倍清晰度抓帧, 每一帧记下时间; actions 里调 mark("名字") 记关键时间点
const fs = require("fs");
const path = require("path");
const { chromium } = require(require.resolve("@playwright/test", { paths: ["/Users/doudou/work/askfolio/apps/web"] }));
(async () => {
  const [actionsFile, out, route = "/learn"] = process.argv.slice(2);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const acct = JSON.parse(fs.readFileSync("acct.json", "utf8"));
  const b = await chromium.launch({ channel: "chrome" });
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, locale: "en-US" });
  await ctx.addInitScript((t) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("askfolio.refresh_token", t); localStorage.setItem("askfolio.locale", "en");
      localStorage.setItem("askfolio.ai-consent", "3"); localStorage.setItem("askfolio.intro-seen", "1");
      sessionStorage.setItem("seeded", "1");
    }
  }, acct.refresh);
  await ctx.addInitScript({ path: __dirname + "/fakespeech.js" }); // 假语音识别 (见 fakespeech.js)
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("ERR", e.message));
  await p.goto("http://localhost:8082" + route, { timeout: 90000 });
  await p.waitForTimeout(9000);
  // 隐藏网页上的文字光标闪烁之外的东西: 输入框的蓝色焦点框 (只有网页有, 手机上没有)
  await p.addStyleTag({ content: "*:focus{outline:none !important}" });

  const cdp = await ctx.newCDPSession(p);
  const frames = [];
  const marks = {};
  let n = 0;
  const t0 = Date.now();
  cdp.on("Page.screencastFrame", async ({ data, sessionId, metadata }) => {
    const file = `f${String(n++).padStart(5, "0")}.jpg`;
    fs.writeFileSync(path.join(out, file), Buffer.from(data, "base64"));
    frames.push({ t: metadata.timestamp * 1000, file });
    await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 860, maxHeight: 1864, everyNthFrame: 1 });
  const startWall = Date.now();
  // p.tap(定位器): 点之前记下位置和时间 (合成时画触点圆圈), 再点
  const taps = [];
  p.tap = async (loc) => {
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    const bx = await loc.boundingBox();
    if (bx) taps.push({ t: Date.now(), x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 });
    await loc.click();
    // 输入框: 网页上点一下不一定拿到焦点, 主动聚焦一次 (手机上点了就能输入)
    if (await loc.evaluate((el) => el.tagName === "INPUT" || el.tagName === "TEXTAREA").catch(() => false)) await loc.focus();
  };
  const mark = (name) => { marks[name] = Date.now(); console.log("mark", name, ((Date.now() - startWall) / 1000).toFixed(1)); };
  await p.waitForTimeout(800);
  mark("start");
  try {
    await eval(fs.readFileSync(actionsFile, "utf8"))(p, mark);
  } catch (e) { console.log("ACTION FAILED", e.message.split("\n")[0]); }
  mark("end");
  await p.waitForTimeout(800);
  await cdp.send("Page.stopScreencast");
  acct.refresh = (await p.evaluate(() => localStorage.getItem("askfolio.refresh_token"))) || acct.refresh;
  fs.writeFileSync("acct.json", JSON.stringify(acct));
  // 帧时间和标记都换成「从第一帧算起的秒数」
  const base = frames[0]?.t ?? startWall;
  const rel = (ms) => (ms - base) / 1000;
  fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify({
    frames: frames.map((f) => ({ t: rel(f.t), file: f.file })),
    taps: taps.map((tp) => ({ t: rel(tp.t), x: tp.x, y: tp.y })),
    marks: Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, rel(v)])),
  }));
  console.log("frames", frames.length);
  await b.close();
})();
