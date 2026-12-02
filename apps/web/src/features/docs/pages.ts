/**
 * 文档站的页面: apps/web/content/docs/<语言>/<网址名>.md, 文件名就是网址 (/docs/<网址名>).
 * 英文 (en/) 是全集: 有哪些页以它为准; 中文 (zh/) 有同名文件就用中文的, 没有就显示英文的.
 * 只在服务端读. 和博客一样, next.config.ts 的 outputFileTracingIncludes 把 content/docs 打进服务端的包里.
 * 文件头的格式和导航规则见 meta.ts; 怎么写一页见 docs/release/docs-site.md.
 */

import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Locale } from "@askfolio/core/i18n";
import { docsSiteOpen, getFeatures } from "@/lib/features";
import { parseDocPage, visiblePages, type DocPage } from "./meta";

const DIR = path.join(process.cwd(), "content", "docs");

async function readPage(locale: Locale, file: string): Promise<DocPage> {
  const localized = path.join(DIR, locale, file);
  const source = await readFile(localized, "utf8").catch(() => readFile(path.join(DIR, "en", file), "utf8"));
  const { meta, body } = parseDocPage(source);
  return { ...meta, slug: file.replace(/\.md$/, ""), body };
}

/** 现在能看的所有页 (后端开关关着的不算; 文档站整个关着时是空的), 按导航顺序排好 */
export async function listDocPages(locale: Locale): Promise<DocPage[]> {
  const features = await getFeatures();
  if (!docsSiteOpen(features)) return [];
  const files = (await readdir(path.join(DIR, "en"))).filter((f) => f.endsWith(".md") && !f.startsWith("_"));
  return visiblePages(await Promise.all(files.map((f) => readPage(locale, f))), features);
}
