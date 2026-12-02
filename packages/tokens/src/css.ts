/**
 * 颜色 → 网页用的 CSS (纯函数): 生成 apps/web/src/app/tokens.css, globals.css 引入它.
 *   @theme   浅色的值 + 色板 (palette.ts, 每种颜色 50–950). Tailwind 按它生成类名 (bg-canvas, text-ink, bg-lilac-100...)
 *   :root    代码高亮的几个颜色. 不放进 @theme: Tailwind 只输出被某个类名用到的 @theme 变量,
 *            这几个是 code-highlight.tsx 在 style 里用 var() 读的, 没有对应的类名, 放进 @theme 会被删掉
 *   .dark    深色模式和浅色不一样的那些 (一样的不写, 自然沿用浅色)
 * 生成的文件不要手改: 改 index.ts, 再跑 `pnpm gen:tokens` (在 apps/web). 单元测试会检查它是不是最新的.
 */

import type { Palette, palette as PaletteRamps } from "./index";

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const line = (name: string, value: string) => `  --color-${kebab(name)}: ${value};`;
const isCode = (name: string) => name.startsWith("code");

export function tokensCss(colors: { light: Palette; dark: Palette; palette: typeof PaletteRamps }): string {
  const names = Object.keys(colors.light) as (keyof Palette)[];
  const block = (selector: string, list: (keyof Palette)[], palette: Palette) => `${selector} {\n${list.map((n) => line(n, palette[n])).join("\n")}\n}\n`;
  return [
    "/* 生成的文件, 不要手改: 来源是 packages/tokens/src/index.ts, 改完在 apps/web 里跑 pnpm gen:tokens */\n",
    block("@theme", names.filter((n) => !isCode(n)), colors.light).replace(/\n}\n$/, `\n${paletteLines(colors.palette)}\n}\n`),
    block(":root", names.filter(isCode), colors.light),
    block(".dark", names.filter((n) => colors.dark[n] !== colors.light[n]), colors.dark),
  ].join("\n");
}

/** 色板的每一档: --color-lilac-100 (两种模式一样, 不进 .dark) */
function paletteLines(palette: typeof PaletteRamps): string {
  return Object.entries(palette)
    .flatMap(([family, steps]) => Object.entries(steps).map(([step, value]) => line(`${family}-${step}`, value)))
    .join("\n");
}
