import type { Document } from "@/lib/api/client";
import type { DocumentSummary } from "@/types/documents";

/**
 * 算出一个知识库里文档的整体状态. 页面头部 (Indexing 标记, 自动刷新) 和提问框 (能不能问) 都用它,
 * 判断标准和后端 services/ask.py 的 _require_ready_documents 一致.
 */

export function summarizeDocuments(items: Document[]): DocumentSummary {
  return {
    total: items.length,
    ready: items.filter((d) => d.status === "ready").length,
    inFlight: items.some((d) => d.status === "pending" || d.status === "processing"),
  };
}

/**
 * 页面头部概况里的文档统计: 文档数 (有没就绪的时候是 "就绪数 / 总数"), 块数.
 * chunks 是检索的单位 (见 DocumentStats), 只有处理完的文档才有.
 * 不算总大小: 用户关心有几份文档, 能不能问, 大小没用
 */
export function documentCounts(items: Document[]): { total: number; ready: number; chunks: number } {
  return {
    total: items.length,
    ready: items.filter((d) => d.status === "ready").length,
    chunks: items.reduce((n, d) => n + (d.stats?.chunks ?? 0), 0),
  };
}
