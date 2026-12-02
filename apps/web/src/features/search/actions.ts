"use server";

/**
 * 顶栏搜索的知识库 / 文档部分: 后端 GET /search (自己的 + 添加着的公共库; 文档只看文件名, 不搜正文).
 * 没登录不查. 使用说明 (文档站的页面) 不在这里: 页面列表由布局传给搜索框, 在浏览器里直接筛 (几页而已).
 */

import type { SearchResults } from "@askfolio/core/api";
import { searchTitles } from "@/lib/api/client";
import { getUserId } from "@/lib/auth/session";

export async function searchAction(query: string): Promise<SearchResults> {
  const q = query.trim();
  if (!q || (await getUserId()) === null) return { libraries: [], documents: [] };
  return searchTitles(q).catch(() => ({ libraries: [], documents: [] }));
}
