import type { Document } from "@/lib/api/client";
import type { DocumentSummary } from "@/types/documents";

/**
 * 算出一个知识库里文档的整体状态。页面头部（Indexing 标记、自动刷新）和提问框（能不能问）都用它，
 * 判断标准和后端 services/ask.py 的 _require_ready_documents 一致。
 */

export function summarizeDocuments(items: Document[]): DocumentSummary {
  return {
    total: items.length,
    ready: items.filter((d) => d.status === "ready").length,
    inFlight: items.some((d) => d.status === "pending" || d.status === "processing"),
  };
}
