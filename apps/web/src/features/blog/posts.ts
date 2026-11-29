/**
 * 博客文章: apps/web/content/blog/<网址名>.md, 文件名就是网址 (/blog/<网址名>).
 * 只在服务端读 (列表页, 文章页, sitemap). 文件随网站一起部署: next.config.ts 的 outputFileTracingIncludes
 * 把 content/blog 打进服务端的包里, 否则 Vercel 上读不到.
 * 怎么写一篇新文章见 docs/release/blog.md.
 */

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { parseFrontmatter, readingMinutes, type PostMeta } from "./frontmatter";

const DIR = path.join(process.cwd(), "content", "blog");

export type Post = PostMeta & { slug: string; body: string; minutes: number };

async function readPost(file: string): Promise<Post> {
  const { meta, body } = parseFrontmatter(await readFile(path.join(DIR, file), "utf8"));
  return { ...meta, slug: file.replace(/\.md$/, ""), body, minutes: readingMinutes(body) };
}

/**
 * 所有已发布的文章, 新的在前. 日期在今天之后的不算 (可以提前写好, 到那天自动出现;
 * 但页面要重新渲染才看得到: 每次请求都会重新读, 所以不用重新部署).
 */
export async function listPosts(now: Date = new Date()): Promise<Post[]> {
  const files = (await readdir(DIR)).filter((f) => f.endsWith(".md") && !f.startsWith("_"));
  const today = now.toISOString().slice(0, 10);
  const posts = await Promise.all(files.map(readPost));
  return posts.filter((p) => p.date <= today).sort((a, b) => b.date.localeCompare(a.date));
}

export async function getPost(slug: string): Promise<Post | null> {
  return (await listPosts()).find((p) => p.slug === slug) ?? null;
}
