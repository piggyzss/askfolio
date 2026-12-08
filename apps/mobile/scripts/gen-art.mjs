/**
 * 网页插画 → 手机 App 用的数据 (src/art/web-art.json). 改了网页的插画后跑: pnpm gen:art
 *
 * 为什么要生成: 网页插画 (apps/web/src/components/illustrations) 是 React + SVG, 颜色写在 Tailwind 的类名里
 * (fill-art-lilac, fill-art-ink/10, color-mix(...)). React Native 不认类名, 手工照着重画又容易走样.
 * 所以在电脑上: 1. 把网页组件渲染成 SVG 字符串  2. 把每个类名换算成颜色和透明度  3. 存成一棵节点树.
 * App 里 src/art/art.tsx 用 react-native-svg 照着这棵树画, 插画的来源始终是网页那一份.
 *
 * 悬停时会动的零件 (网页 group-hover 的那几个) 在节点上标 m: lift (往上抽出), eye (眼睛睁大), mouth (嘴放大),
 * App 的动画只动这些零件, 和网页悬停时的动作一样.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const { colors } = await import(join(root, "packages/tokens/src/index.ts")).catch(async () => {
  // Node 读不了 .ts: 用 esbuild 先转一下
  const out = join(mkdtempSync(join(tmpdir(), "tokens-")), "tokens.mjs");
  await build({ entryPoints: [join(root, "packages/tokens/src/index.ts")], outfile: out, format: "esm", bundle: true, logLevel: "warning" });
  return import(out);
});

// 1. 渲染网页组件
const bundle = join(mkdtempSync(join(tmpdir(), "art-")), "entry.cjs");
await build({
  entryPoints: [join(here, "art-entry.tsx")], outfile: bundle, bundle: true, platform: "node", jsx: "automatic", logLevel: "warning",
  alias: { react: join(root, "node_modules/react"), "react-dom": join(root, "node_modules/react-dom") },
});
const svgs = JSON.parse(execFileSync("node", [bundle], { maxBuffer: 64 * 1024 * 1024 }).toString());

// 2. 类名 → 颜色. 颜色取自 @askfolio/tokens (和网页 globals.css 一致, 有测试比对); 用浅色模式的值
const L = colors.light;
const NAMED = {
  "art-lilac": L.artLilac, "art-lilac-deep": L.artLilacDeep, "art-butter": L.artButter, "art-peach": L.artPeach,
  "art-coral": L.artCoral, "art-mint": L.artMint, "art-sky": L.artSky, "art-ink": L.artInk, "art-paper": L.artPaper,
  "art-rule": L.artRule, white: "#ffffff", surface: L.surface, ok: L.ok,
};
// globals.css 里 :root 的两个插画浓淡 (浅色模式)
const VARS = { "--art-tint-light": "86%", "--art-tint-mid": "100%" };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb) => "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a, b, p) => toHex(hex(a).map((v, i) => v * p + hex(b)[i] * (1 - p)));

function paint(value) {
  // value: "art-lilac" | "art-ink/10" | "art-ink/[0.04]" | "[color-mix(in_srgb,var(--color-art-lilac)_45%,var(--color-surface))]"
  const m = value.match(/^\[color-mix\(in_srgb,var\(--color-([a-z-]+)\)_(.+?),var\(--color-([a-z-]+)\)\)\]$/);
  if (m) {
    const p = parseFloat(VARS[m[2].replace(/^var\((.+)\)$/, "$1")] ?? m[2]) / 100;
    return { color: mix(NAMED[m[1]], NAMED[m[3]], p), opacity: 1 };
  }
  const [name, op] = value.split("/");
  if (!(name in NAMED)) return null;
  const opacity = op === undefined ? 1 : op.startsWith("[") ? parseFloat(op.slice(1, -1)) : parseFloat(op) / 100;
  return { color: NAMED[name], opacity };
}

function resolveClasses(cls, attrs) {
  const out = {};
  for (const c of cls.split(/\s+/).filter(Boolean)) {
    if (c.includes(":") && !c.startsWith("[")) {
      // 悬停时的动作: 只认三种, 其余 (变色, transition) 忽略
      const lift = c.match(/^group-hover:-translate-y-([\d.]+)$/);
      if (lift) out.m = { k: "lift", d: parseFloat(lift[1]) * 4 };
      else if (c === "group-hover/folio:scale-y-110") out.m = { k: "eye" };
      else if (c === "group-hover/folio:scale-125" || c === "group-hover/folio:scale-x-125") out.m = { k: "mouth" };
      continue;
    }
    if (c === "fill-none") out.fill = "none";
    else if (c.startsWith("fill-")) { const p = paint(c.slice(5)); if (p) { out.fill = p.color; if (p.opacity < 1) out.fillOpacity = p.opacity; } }
    else if (c.startsWith("stroke-")) { const p = paint(c.slice(7)); if (p) { out.stroke = p.color; if (p.opacity < 1) out.strokeOpacity = p.opacity; } }
    else if (c === "font-mono") out.fontFamily = "Menlo";
  }
  return { ...attrs, ...out };
}

// 3. SVG 字符串 → 节点树 [tag, attrs, children | text]. 服务端渲染的输出很规整, 一个小解析器就够
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
function parse(svg) {
  const re = /<(\/?)([a-z]+)((?:\s+[a-zA-Z:-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g;
  const stack = [["root", {}, []]];
  for (const m of svg.matchAll(re)) {
    if (m[5] !== undefined) { const t = m[5].trim(); if (t) stack.at(-1)[2].push(t); continue; }
    if (m[1]) { const node = stack.pop(); stack.at(-1)[2].push(node); continue; }
    const attrs = {};
    let cls = "";
    for (const a of m[3].matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)) {
      if (a[1] === "class") cls = a[2];
      else if (a[1] !== "aria-hidden" && a[1] !== "style") attrs[camel(a[1])] = a[2];
    }
    const node = [m[2], resolveClasses(cls, attrs), []];
    if (m[4]) stack.at(-1)[2].push(node); else stack.push(node);
  }
  return stack[0][2][0];
}

const out = {};
for (const [k, svg] of Object.entries(svgs)) out[k] = parse(svg);
writeFileSync(join(here, "../src/art/web-art.json"), JSON.stringify(out));
console.log(`web-art.json: ${Object.keys(out).length} 张插画`);

// 4. 网页的分享卡图片 (apps/web/src/app/api/milestone-card/) 也要这几张插画: 画图片的引擎 (next/og) 读不懂
// Tailwind 类名, 所以用这里换算好颜色的节点树拼回 SVG 字符串, 写成一个 TS 文件给它用
const kebab = (k) => (k === "viewBox" ? k : k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()));
const toSvg = ([tag, attrs, kids]) => {
  const a = Object.entries(attrs).filter(([k]) => k !== "m" && k !== "fontFamily").map(([k, v]) => ` ${kebab(k)}="${v}"`).join("");
  const inner = kids.map((c) => (typeof c === "string" ? c : toSvg(c))).join("");
  return tag === "svg" ? `<svg xmlns="http://www.w3.org/2000/svg"${a}>${inner}</svg>` : `<${tag}${a}>${inner}</${tag}>`;
};
const CARD_ART = ["folio_lilac_wow", "folio_mint_wow", "sparkle_lilac", "sparkle_sky", "sparkle_butter"];
const cardArt = Object.fromEntries(CARD_ART.map((k) => [k, toSvg(out[k])]));
writeFileSync(
  join(here, "../../web/src/app/api/milestone-card/art.ts"),
  `// 由 apps/mobile/scripts/gen-art.mjs 生成 (pnpm gen:art), 不要手改. 分享卡用的插画, 颜色已经换算好\n` +
    `export const CARD_ART = ${JSON.stringify(cardArt, null, 2)} as const;\n`,
);
console.log(`milestone-card/art.ts: ${CARD_ART.length} 张`);
