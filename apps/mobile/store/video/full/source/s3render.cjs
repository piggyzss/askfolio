// node s3render.cjs preview t1 t2 ... | node s3render.cjs all
const fs = require("fs");
const { chromium } = require(require.resolve("@playwright/test", { paths: ["/Users/doudou/work/askfolio/apps/web"] }));
(async () => {
  const [mode, ...ts] = process.argv.slice(2);
  const b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto("file://" + process.cwd() + "/s3.html");
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1200);
  await p.evaluate((m) => window.setup(m), JSON.parse(fs.readFileSync("rec-v2a/manifest.json", "utf8")));
  if (mode === "preview") { for (const t of ts) { await p.evaluate((t) => window.render(t), +t); await p.screenshot({ path: `s3-pv-${t}.png` }); } }
  else {
    fs.rmSync("s3-frames", { recursive: true, force: true }); fs.mkdirSync("s3-frames");
    const n = Math.round((await p.evaluate(() => window.DURATION)) * 30);
    for (let i = 0; i < n; i++) { await p.evaluate((t) => window.render(t), i / 30); await p.screenshot({ path: `s3-frames/f${String(i).padStart(4, "0")}.png` }); }
    console.log("frames", n);
  }
  await b.close();
})();
