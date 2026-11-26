/**
 * 桌面端加载哪个网址.
 *
 * 网页依赖 Next 的服务端 (Server Action, 服务端渲染, 和后端之间的服务间密钥), 没法打包成本地文件,
 * 所以桌面窗口加载的是网页服务 (docs/ideas/platform/multi-platform.md "为什么这样选").
 *   开发: 默认 http://localhost:3001 (作者的 next dev)
 *   打包: package.json 的 askfolio.url 填线上地址; 环境变量 ASKFOLIO_URL 可以临时覆盖 (e2e 也用它)
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

// 编译后在 dist/ 里, package.json 在上一层 (打包后也是: electron-builder 把它放在 App 根目录)
const pkg = JSON.parse(readFileSync(join(__dirname, "..", "package.json"), "utf8")) as { askfolio: { url: string } };

export const APP_URL = new URL(process.env.ASKFOLIO_URL ?? pkg.askfolio.url);

/** 是不是我们自己的网页 (同一个源): 只有它能留在窗口里、能调用桌面桥 */
export function isAppUrl(url: string): boolean {
  try {
    return new URL(url).origin === APP_URL.origin;
  } catch {
    return false;
  }
}
