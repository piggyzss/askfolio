import type { Document } from "@/lib/api/client";
import type { DocumentSummary } from "@/types/documents";
import { formatBytes, plural } from "@/lib/format";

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
 * 左栏底部的一行汇总: "3 documents · 12.4 KB · 48 chunks"; 有没就绪的时候第一段换成 "2 of 3 ready".
 * chunks 是检索的单位 (见 DocumentStats), 只有处理完的文档才有; 一个都没有时不写这一段.
 */
export function documentTotals(items: Document[]): string {
  const ready = items.filter((d) => d.status === "ready").length;
  const bytes = items.reduce((n, d) => n + d.size_bytes, 0);
  const chunks = items.reduce((n, d) => n + (d.stats?.chunks ?? 0), 0);
  const count = ready < items.length ? `${ready} of ${items.length} ready` : plural(items.length, "document");
  return [count, formatBytes(bytes), chunks > 0 && plural(chunks, "chunk")]
    .filter(Boolean)
    .join(" · ");
}
