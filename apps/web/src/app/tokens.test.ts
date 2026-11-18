/**
 * globals.css 的颜色和共享包 @askfolio/tokens (手机 App 用) 必须一样.
 * 改了一边忘了另一边, 这个测试失败, 报出哪个颜色不一样.
 * 只比十六进制写死的颜色: color-mix() 这种算出来的颜色, 手机端自己算.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { colors } from "@askfolio/tokens";
import { describe, expect, it } from "vitest";

const css = readFileSync(fileURLToPath(new URL("./globals.css", import.meta.url)), "utf8");

/** 从 start 那一行开始, 取到和它配对的右花括号 */
function block(start: RegExp): string {
  const from = css.search(start);
  let depth = 0;
  for (let i = from; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(from, i + 1);
  }
  throw new Error(`unclosed block ${start}`);
}

const camel = (name: string) => name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

function hexColors(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of text.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)) out[camel(m[1])] = m[2].toLowerCase();
  return out;
}

describe("design tokens", () => {
  it("light colors match @theme and :root", () => {
    const roots = [...css.matchAll(/:root \{([^}]*)\}/g)].map((m) => m[1]).join("\n");
    expect({ ...colors.light }).toEqual({ ...hexColors(block(/^@theme \{/m)), ...hexColors(roots) });
  });

  it("dark colors match .dark (the rest falls back to light)", () => {
    expect({ ...colors.dark }).toEqual({ ...colors.light, ...hexColors(block(/^\.dark \{/m)) });
  });
});
