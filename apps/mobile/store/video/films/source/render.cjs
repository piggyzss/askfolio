// node render.cjs <film.html> preview t1 t2 ... | node render.cjs <film.html> all <dir>
const fs = require("fs");
const path = require("path");
const { chromium } = require(require.resolve("@playwright/test", { paths: ["/Users/doudou/work/askfolio/apps/web"] }));
(async () => {
  const [file, mode, ...rest] = process.argv.slice(2);
  const b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto("file://" + path.resolve(file));
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1000);
  const name = path.basename(file, ".html");
  if (mode === "preview") { for (const t of rest) { await p.evaluate((t) => window.render(t), +t); await p.screenshot({ path: `pv-${name}-${t}.png` }); } }
  else { const dir = rest[0]; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
    const n = Math.round((await p.evaluate(() => window.DURATION)) * 30);
    for (let i = 0; i < n; i++) { await p.evaluate((t) => window.render(t), i / 30); await p.screenshot({ path: `${dir}/f${String(i).padStart(4, "0")}.png` }); }
    console.log(dir, n); }
  await b.close();
})();
