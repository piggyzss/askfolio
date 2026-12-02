/**
 * Markdown 文件头 (frontmatter): 开头两行 `---` 之间一行一个 `键: 值` (值可以加引号), 后面是正文.
 * 只认这种最简单的写法, 不装 YAML 解析库: 文件都是我们自己写的.
 * 博客 (features/blog/frontmatter.ts) 和文档站 (features/docs/meta.ts) 共用, 各自检查自己要的键.
 */
export function splitFrontmatter(source: string): { fields: Record<string, string>; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source);
  if (!match) throw new Error("Missing frontmatter: the file must start with a --- block");
  const fields: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z]+):\s*(.*)$/.exec(line.trim());
    if (kv) fields[kv[1]] = kv[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return { fields, body: match[2].trim() };
}
