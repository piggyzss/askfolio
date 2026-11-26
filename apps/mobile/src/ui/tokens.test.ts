/**
 * 样式档位守门: 间距、圆角、字号、行高、图标大小、透明度、按下效果、边框粗细只能用 theme.ts 的档位, 不在组件里写数字.
 * 数字一多, 每处差一两像素, 排出来就乱 (作者 2026-11-25 / 26 的要求). 手机端没有 ESLint, 用一条测试扫源码.
 *   间距 (space): 值里出现 1-40 的数字就算违规 (0 可以; 比 40 大的是「给插画 / 浮着的按钮让位」; 乘除里的数, 比如 THUMB / 2, 不算)
 *   圆角 (radius): borderRadius 后面直接是数字, 或者在档位上加减数字
 *   字号 / 行高 (typo): fontSize / lineHeight 后面直接是数字 (比 100 大的是装饰用的大字形, 不算; 按比例算的, 比如 size * 0.5, 不算)
 *   图标 (iconSize): <Feather size={数字}>
 *   透明度 (alphas): alpha(颜色, 数字)
 *   按下 (pressedOpacity): opacity: pressed ? 数字 : 1
 *   边框 (border): borderWidth: 数字
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
const PROP = /\b(?:(?:margin|padding)(?:Top|Bottom|Left|Right|Horizontal|Vertical|Start|End)?|gap|rowGap|columnGap): /g;
const NUM = /(?<![\w.[])(\d+(?:\.\d+)?)(?![\w.\]])/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return files(p);
    return /\.tsx?$/.test(f) && !f.endsWith(".test.ts") && f !== "theme.ts" && !p.includes("/art/") ? [p] : [];
  });
}

/** 一个属性的值: 到同一层的逗号 / 右括号 / 换行为止 */
function valueAt(s: string, start: number): string {
  let depth = 0;
  for (let j = start; j < s.length; j++) {
    const c = s[j];
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) {
      if (depth === 0) return s.slice(start, j);
      depth--;
    } else if ((c === "," || c === "\n") && depth === 0) return s.slice(start, j);
  }
  return s.slice(start);
}

function violations(): string[] {
  const out: string[] = [];
  for (const p of [...files(join(ROOT, "app")), ...files(join(ROOT, "src"))]) {
    const s = readFileSync(p, "utf8");
    const where = (i: number) => `${relative(ROOT, p)}:${s.slice(0, i).split("\n").length}`;
    for (const m of s.matchAll(PROP)) {
      const val = valueAt(s, m.index! + m[0].length);
      for (const n of val.matchAll(NUM)) {
        const v = Number(n[1]);
        const before = val.slice(0, n.index).trimEnd();
        if (v === 0 || v > 40 || before.endsWith("/") || before.endsWith("*")) continue;
        out.push(`${where(m.index!)}  ${m[0]}${val.trim()}`);
      }
    }
    const rules: [RegExp, (m: RegExpMatchArray) => boolean][] = [
      [/borderRadius: (\d|radius\.\w+ ?[+-] ?\d)/g, () => true],
      [/(?:fontSize|lineHeight): (?:[^,}]*[?:] )?(\d+(?:\.\d+)?)(?![\w.])/g, (m) => Number(m[1]) <= 100],
      [/<Feather\b[^>]*?size=\{[^}]*?(?<![\w[.])\d+(?![\w\].])[^}]*\}/g, () => true],
      // 透明度: 直接写数字, 或者写在条件里 (now ? 0.6 : 0.28) 都算
      [/alpha\([^()]*?(?:\([^()]*\))?, [^()]*?(?<![\w[.])(0?\.\d+)(?![\w\].])[^()]*\)/g, () => true],
      [/opacity: [^,{}?]*pressed[^,{}?]*\? 0?\.\d+/g, () => true],
      [/border(?:Top|Bottom|Left|Right)?Width: \d/g, () => true],
    ];
    for (const [re, bad] of rules) for (const m of s.matchAll(re)) if (bad(m)) out.push(`${where(m.index!)}  ${m[0]}`);
  }
  return out;
}

describe("layout tokens", () => {
  it("uses theme tokens instead of raw numbers", () => {
    expect(violations()).toEqual([]);
  });
});
