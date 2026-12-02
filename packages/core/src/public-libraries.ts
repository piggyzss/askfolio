/**
 * 公共知识库目录的搜索和标签筛选 (网页和手机同一条规则; 后端把整个目录一次给完, 不多).
 *   关键词: 不分大小写, 名字或简介里有
 *   标签:   库的标签里有这一个
 */

import type { PublicLibrary } from "./api";

export function filterLibraries<T extends Pick<PublicLibrary, "name" | "description" | "catalog">>(
  items: readonly T[],
  query: string,
  tag: string | null | undefined,
): T[] {
  const q = query.trim().toLowerCase();
  return items.filter(
    (item) =>
      (!tag || (item.catalog.tags as readonly string[]).includes(tag)) &&
      (!q || item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q)),
  );
}
