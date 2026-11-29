// node fullrender.cjs <portrait|landscape> preview t1 t2 ... | node fullrender.cjs <layout> all <dir>   (环境变量 T='{...}' 覆盖分段时间)
const fs = require("fs");
const { chromium } = require(require.resolve("@playwright/test", { paths: ["/Users/doudou/work/askfolio/apps/web"] }));
(async () => {
  const [layout, mode, ...rest] = process.argv.slice(2);
  const land = layout === "landscape";
  const b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage({ viewport: { width: land ? 1920 : 1080, height: land ? 1080 : 1920 } });
  if (process.env.T) await p.addInitScript((s) => { window.T = JSON.parse(s); }, process.env.T);
  await p.goto(`file://${process.cwd()}/full.html?layout=${layout}`);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1200);
  const m = {}; for (const r of ["rec-C", "rec-D", "rec-F", "rec-M", "rec-V"]) m[r] = JSON.parse(fs.readFileSync(`${r}/manifest.json`, "utf8"));
  await p.evaluate((m) => window.setup(m), m);
  if (mode === "preview") { for (const t of rest) { await p.evaluate((t) => window.render(t), +t); await p.screenshot({ path: `full-${layout}-pv-${t}.png` }); } }
  else { const dir = rest[0]; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
    const n = Math.round((await p.evaluate(() => window.DURATION)) * 30);
    for (let i = 0; i < n; i++) { await p.evaluate((t) => window.render(t), i / 30); await p.screenshot({ path: `${dir}/f${String(i).padStart(4, "0")}.png` }); }
    console.log(dir, n); }
  await b.close();
})();
