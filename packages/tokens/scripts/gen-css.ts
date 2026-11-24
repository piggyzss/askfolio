// 生成网页的 tokens.css (见 src/css.ts). 在 apps/web 里: pnpm gen:tokens
import { writeFileSync } from "node:fs";
import { tokensCss } from "../src/css.ts";
import { colors } from "../src/index.ts";

const out = new URL("../../../apps/web/src/app/tokens.css", import.meta.url);
writeFileSync(out, tokensCss(colors));
console.log(`wrote ${out.pathname}`);
