/**
 * 全对通关彩蛋的动图: 每个场景用 scenes.cjs 逐帧画成 SVG → 本机 Chrome 截图 → ffmpeg 合成循环 GIF,
 * 同时写进网页 (apps/web/public/assets/celebrate/) 和手机 (apps/mobile/assets/celebrate/).
 * 场景列表和 @askfolio/core/learn 的 CELEBRATIONS 一致 (scenes.cjs 的 SCENES).
 *
 *   node scripts/celebrate/build.cjs            全部重新生成
 *   node scripts/celebrate/build.cjs beach      只生成一个
 *   node scripts/celebrate/build.cjs --sheet    不出 GIF, 每个场景抽 8 帧拼一张图 (调动作时看)
 *
 * 要有 ffmpeg (brew install ffmpeg) 和本机 Chrome (和 e2e 一样用 channel: "chrome").
 * 3 秒一圈, 60 帧 (20fps). 网页是横版 480 × 360; 手机是竖版 (和手机屏幕一样的比例, 整屏铺满), 432 × 935.
 *   --only=web / --only=mobile   只生成一端
 */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");
const { render, renderPortrait } = require("./scenes.cjs");

const SHIP = ["hula", "beach", "disco", "pool", "icecream"];
const FRAMES = 60;
const ROOT = path.resolve(__dirname, "../..");
/** 网页: 横版 480 × 360 (收获页上的弹窗); 手机: 竖版 (整屏铺满, 390 × 844 的画布出成 432 宽) */
const TARGETS = {
  web: { dir: path.join(ROOT, "apps/web/public/assets/celebrate"), draw: render, size: [800, 600], width: 480 },
  mobile: { dir: path.join(ROOT, "apps/mobile/assets/celebrate"), draw: renderPortrait, size: [780, 1688], width: 432 },
};

(async () => {
  const args = process.argv.slice(2);
  const sheet = args.includes("--sheet");
  const only = args.find((a) => a.startsWith("--only="))?.slice(7);
  const names = args.filter((a) => !a.startsWith("--"));
  const browser = await chromium.launch({ channel: "chrome" });
  for (const [target, cfg] of Object.entries(TARGETS)) {
    if (only && only !== target) continue;
    const [w, h] = cfg.size;
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(`<html><body style="margin:0"><div id="r"></div></body></html>`);
    for (const name of SHIP) {
      if (names.length && !names.includes(name)) continue;
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), `celebrate-${target}-${name}-`));
      const list = sheet ? [0, 8, 15, 23, 30, 38, 45, 53] : [...Array(FRAMES).keys()];
      for (const i of list) {
        await page.evaluate((svg) => (document.getElementById("r").innerHTML = svg), cfg.draw(name, i / FRAMES));
        await page.screenshot({ path: path.join(dir, `f${String(i).padStart(3, "0")}.png`), clip: { x: 0, y: 0, width: w, height: h } });
      }
      const input = ["-pattern_type", "glob", "-i", path.join(dir, "*.png")];
      if (sheet) {
        const out = path.join(os.tmpdir(), `celebrate-${target}-${name}-sheet.png`);
        execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...input, "-vf", `scale=${target === "web" ? 400 : 240}:-1,tile=${target === "web" ? "4x2" : "8x1"}`, "-frames:v", "1", out]);
        console.log(out);
      } else {
        const gif = path.join(dir, `${name}.gif`);
        const vf = `scale=${cfg.width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;
        execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-framerate", "20", ...input, "-vf", vf, "-loop", "0", gif]);
        fs.copyFileSync(gif, path.join(cfg.dir, `${name}.gif`));
        console.log(`${target}/${name}.gif (${Math.round(fs.statSync(gif).size / 1024)} KB)`);
      }
      fs.rmSync(dir, { recursive: true, force: true });
    }
    await page.close();
  }
  await browser.close();
})();
