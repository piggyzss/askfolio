/**
 * 排版档位守门: 间距 (margin / padding / gap) 和圆角只能用 theme.ts 的 space / radius 几档, 不在组件里写数字.
 * 数字一多, 每处差一两像素, 排出来就乱 (作者 2026-11-25 的要求). 手机端没有 ESLint, 用一条测试扫源码.
 *   间距: 值里出现 1-40 的数字就算违规 (0 可以; 比 40 大的是「给插画 / 浮着的按钮让位」, 可以; 乘除里的数, 比如 THUMB / 2, 不算)
 *   圆角: borderRadius 后面直接是数字, 或者在 radius 档位上加减数字, 都算违规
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
    return /\.tsx?$/.test(f) && !f.endsWith(".test.ts") && f !== "theme.ts" ? [p] : [];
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
    for (const m of s.matchAll(/borderRadius: (\d|radius\.\w+ ?[+-] ?\d)/g)) out.push(`${where(m.index!)}  ${m[0]}`);
  }
  return out;
}

describe("layout tokens", () => {
  it("uses space / radius tokens instead of raw numbers", () => {
    expect(violations()).toEqual([]);
  });
});
