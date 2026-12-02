/**
 * 公共知识库目录的搜索、标签筛选和排序 (网页和手机同一条规则; 后端把整个目录一次给完, 不多).
 *   关键词: 不分大小写, 名字或简介里有
 *   标签:   库的标签里有这一个
 *   排序:   按「关于你」(身份 + 细分) 把相关的标签排前面, 带这些标签的库也排前面 (已添加的始终最前)
 */

import type { LearnerProfile, PublicLibrary } from "./api";

type Item = Pick<PublicLibrary, "name" | "description" | "catalog" | "added">;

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

const CODE = ["frontend", "backend", "python", "javascript", "ai", "database", "devops", "mobile", "language"];

/** 「关于你」的细分 (没有细分就看身份) → 该排前面的标签, 越靠前越相关. 没答过「关于你」就是空的 (照后端的顺序) */
const PREFERRED: Record<string, readonly string[]> = {
  developer: CODE,
  programming: CODE,
  designer: ["writing", "product", "frontend"],
  design: ["writing", "product", "frontend"],
  product: ["product", "writing", "ai"],
  business: ["product", "writing", "ai"],
  languages: ["english", "writing", "knowledge"],
  humanities: ["knowledge", "writing", "english"],
  teacher: ["knowledge", "english", "writing"],
  finance: ["knowledge", "ai", "writing"],
  healthcare: ["knowledge", "english", "writing"],
  student: ["knowledge", "english", "ai", "python"],
  worker: ["writing", "product", "knowledge"],
  explorer: ["knowledge", "english", "ai"],
};

export function preferredTags(profile: Pick<LearnerProfile, "role" | "detail"> | null | undefined): readonly string[] {
  if (!profile) return [];
  const byDetail = profile.detail && profile.detail !== "other" ? PREFERRED[profile.detail] : undefined;
  return byDetail ?? (profile.role ? (PREFERRED[profile.role] ?? []) : []);
}

/** 标签: 相关的按相关程度排前面, 其余照原来的顺序 */
export function rankTags(tags: readonly string[], preferred: readonly string[]): string[] {
  const rank = (t: string) => (preferred.includes(t) ? preferred.indexOf(t) : preferred.length + tags.indexOf(t));
  return [...tags].sort((a, b) => rank(a) - rank(b));
}

/** 库: 已添加的最前; 其余按和「关于你」相关的程度 (带的标签越靠前越相关), 一样相关的保持原来的顺序 */
export function rankLibraries<T extends Item>(items: readonly T[], preferred: readonly string[]): T[] {
  const score = (item: T) => {
    const hits = (item.catalog.tags as readonly string[]).map((t) => preferred.indexOf(t)).filter((i) => i >= 0);
    return hits.length ? Math.min(...hits) : preferred.length;
  };
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => Number(b.item.added) - Number(a.item.added) || score(a.item) - score(b.item) || a.i - b.i)
    .map((x) => x.item);
}

/**
 * 公共资源库的浏览页 (网页和手机一样): 标签和资源库都按「关于你」排序 (相关的在前), 再按搜索词和选中的标签筛选.
 * 没填「关于你」(profile 为空) 就是后端给的原顺序.
 */
export function browseLibraries<T extends Item & Pick<PublicLibrary, "name" | "description" | "catalog">>(
  list: { items: readonly T[]; tags: readonly string[] },
  profile: Pick<LearnerProfile, "role" | "detail"> | null | undefined,
  query: string,
  tag: string | null,
): { tags: string[]; items: T[] } {
  const preferred = preferredTags(profile);
  return { tags: rankTags(list.tags, preferred), items: filterLibraries(rankLibraries(list.items, preferred), query, tag) };
}
