// 做题时用的小工具 (被 v2*.js 读进来)
const fs = require("fs");
const DOCS = fs.readdirSync("/Users/doudou/work/askfolio/apps/mobile/store/demo-docs").map((f) => fs.readFileSync("/Users/doudou/work/askfolio/apps/mobile/store/demo-docs/" + f, "utf8").toLowerCase()).join("\n");
const words = (s) => s.toLowerCase().match(/[a-z]{4,}/g) || [];
// 选和原文用词最接近的选项: 选项里有多少词在原文里出现过 (按比例, 再按长度微调)
async function pickBest(p) {
  const radios = p.getByRole("radio");
  const texts = (await radios.allInnerTexts()).map((t) => t.replace(/^[A-D]\n/, ""));
  let best = 0, bestScore = -1;
  texts.forEach((t, i) => {
    const w = words(t);
    const score = w.length ? w.filter((x) => DOCS.includes(x)).length / w.length + w.length * 0.01 : 0;
    if (score > bestScore) { bestScore = score; best = i; }
  });
  return radios.nth(best);
}
// 把这一轮剩下的题快速做完 (不在镜头里用): 选择题按上面选, 讲解题点「不确定」, 闪卡点「记得」
async function finishRound(p, mark) {
  for (let i = 0; i < 40; i++) {
    if (await p.getByText("See what you picked up").isVisible().catch(() => false)) { mark && mark("roundend"); await p.getByText("See what you picked up").click(); await p.waitForTimeout(3000); return; }
    if (await p.getByRole("button", { name: "Check answer" }).isVisible().catch(() => false)) {
      await (await pickBest(p)).click(); await p.getByRole("button", { name: "Check answer" }).click(); await p.waitForTimeout(4000);
    } else if (await p.getByPlaceholder(/Write it the way/).isVisible().catch(() => false)) {
      await p.getByText("I'm not sure", { exact: true }).click(); await p.waitForTimeout(6000);
    } else if (await p.getByText("Tap to see the answer").isVisible().catch(() => false)) {
      await p.getByText("Tap to see the answer").click(); await p.waitForTimeout(900); await p.getByText("Knew it").click(); await p.waitForTimeout(2500); continue;
    }
    if (await p.getByText("Skip follow-up").isVisible().catch(() => false)) { await p.getByText("Skip follow-up").click(); await p.waitForTimeout(3000); }
    if (await p.getByText("Next question").isVisible().catch(() => false)) { await p.getByText("Next question").click(); await p.waitForTimeout(3500); }
    else await p.waitForTimeout(2500);
  }
}
module.exports = { pickBest, finishRound };
