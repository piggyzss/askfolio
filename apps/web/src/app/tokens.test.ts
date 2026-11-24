/**
 * 网页的颜色 (tokens.css) 由共享包 @askfolio/tokens 生成, 三端只有那一份.
 * 改了 packages/tokens/src/index.ts 忘了重新生成 (pnpm gen:tokens), 或者有人手改了 tokens.css, 这个测试失败.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { colors } from "@askfolio/tokens";
import { tokensCss } from "@askfolio/tokens/css";
import { describe, expect, it } from "vitest";

describe("design tokens", () => {
  it("tokens.css is generated from @askfolio/tokens and up to date", () => {
    const css = readFileSync(fileURLToPath(new URL("./tokens.css", import.meta.url)), "utf8");
    expect(css).toBe(tokensCss(colors));
  });

  it("globals.css has no hand-written color values", () => {
    const css = readFileSync(fileURLToPath(new URL("./globals.css", import.meta.url)), "utf8");
    expect(css.match(/--color-[a-z0-9-]+:\s*#[0-9a-fA-F]{3,8}/g) ?? []).toEqual([]);
  });
});
