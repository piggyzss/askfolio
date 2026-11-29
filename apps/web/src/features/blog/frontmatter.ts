/**
 * 博客文章的文件头 (frontmatter): .md 开头两行 `---` 之间的 `键: 值`, 后面是正文.
 *
 *   ---
 *   title: Active Recall vs. Rereading
 *   description: 一句话摘要 (列表页和搜索结果里显示)
 *   date: 2026-11-29
 *   ---
 *   正文 (Markdown)
 *
 * 只认这种最简单的写法 (一行一个键, 值可以加引号), 不装 YAML 解析库: 文章是我们自己写的, 不需要更多.
 */

export type PostMeta = { title: string; description: string; date: string };

const REQUIRED = ["title", "description", "date"] as const;

export function parseFrontmatter(source: string): { meta: PostMeta; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source);
  if (!match) throw new Error("Missing frontmatter: the file must start with a --- block");
  const fields: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z]+):\s*(.*)$/.exec(line.trim());
    if (kv) fields[kv[1]] = kv[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  for (const key of REQUIRED) {
    if (!fields[key]) throw new Error(`Missing frontmatter field: ${key}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date)) throw new Error(`date must be YYYY-MM-DD, got ${fields.date}`);
  return {
    meta: { title: fields.title, description: fields.description, date: fields.date },
    body: match[2].trim(),
  };
}

/** 阅读时间: 英文按每分钟 230 词算, 至少 1 分钟 */
export function readingMinutes(body: string): number {
  const words = body.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 230));
}
