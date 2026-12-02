/**
 * 文档站 (/docs) 的纯函数: 解析一页的文件头、排出导航顺序、找上一页 / 下一页、填占位符.
 * 读文件在 pages.ts (只在服务端), 这里不碰文件系统, 方便测试.
 *
 * 一页文档的文件头:
 *
 *   ---
 *   title: Connect Claude Code and Cursor
 *   description: 一句话摘要 (目录页和搜索结果里显示)
 *   nav: Setup              // 可选: 左边目录里显示的短名字 (不写就用 title); title 是页面大标题, 可以长
 *   group: mcp              // 属于导航里的哪一组, 见 GROUPS
 *   order: 2                // 组内的先后, 小的在前
 *   feature: mcp            // 可选: 后端开关 (GET /app/config 的 features) 关着时这一页不显示
 *   ---
 */

import type { Features } from "@/lib/features";
import { splitFrontmatter } from "@/lib/frontmatter";

/** 导航里的分组, 按这个顺序显示. 组名在文案字典 docs.groups 里 */
export const GROUPS = ["start", "mcp"] as const;
export type Group = (typeof GROUPS)[number];

export type DocMeta = {
  title: string;
  /** 左边目录里的短名字, 没写就用 title */
  nav: string;
  description: string;
  group: Group;
  order: number;
  feature?: keyof Features;
};

export type DocPage = DocMeta & { slug: string; body: string };

export function parseDocPage(source: string): { meta: DocMeta; body: string } {
  const { fields, body } = splitFrontmatter(source);
  for (const key of ["title", "description", "group", "order"] as const) {
    if (!fields[key]) throw new Error(`Missing frontmatter field: ${key}`);
  }
  if (!(GROUPS as readonly string[]).includes(fields.group)) {
    throw new Error(`group must be one of ${GROUPS.join(", ")}, got ${fields.group}`);
  }
  const order = Number(fields.order);
  if (!Number.isFinite(order)) throw new Error(`order must be a number, got ${fields.order}`);
  return {
    meta: {
      title: fields.title,
      nav: fields.nav || fields.title,
      description: fields.description,
      group: fields.group as Group,
      order,
      ...(fields.feature ? { feature: fields.feature as keyof Features } : {}),
    },
    body,
  };
}

/** 按开关去掉还没上线的页, 再按「组的顺序 → 组内 order」排好 */
export function visiblePages(pages: DocPage[], features: Features): DocPage[] {
  return pages
    .filter((p) => !p.feature || features[p.feature])
    .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.order - b.order);
}

/** 排好的页按组分开, 空组不要 */
export function groupPages(pages: DocPage[]): { group: Group; pages: DocPage[] }[] {
  return GROUPS.map((group) => ({ group, pages: pages.filter((p) => p.group === group) })).filter(
    (g) => g.pages.length > 0,
  );
}

/** 排好的页里, 这一页的上一页和下一页 (跨组也接着走) */
export function neighbors(pages: DocPage[], slug: string): { prev: DocPage | null; next: DocPage | null } {
  const i = pages.findIndex((p) => p.slug === slug);
  if (i < 0) return { prev: null, next: null };
  return { prev: pages[i - 1] ?? null, next: pages[i + 1] ?? null };
}

/**
 * 正文里的占位符 `{{NAME}}` 换成真实的值 (比如 MCP 的地址: 本地、线上不一样, 不能写死在文档里).
 * 没给值的占位符原样留着, 一眼能看出漏了.
 */
export function fillPlaceholders(body: string, values: Record<string, string>): string {
  return body.replace(/\{\{([A-Z_]+)\}\}/g, (whole, name: string) => values[name] ?? whole);
}
