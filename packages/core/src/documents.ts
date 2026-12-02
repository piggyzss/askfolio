/**
 * 知识库里的文档: 状态怎么归总、能不能提问 / 练习、失败的原因、列表怎么分组 (网页和手机共用, 只有界面各写各的).
 * 判断标准和后端一致: 能不能问 = 有没有已就绪的文档 (ask/services/ask.py 的 _require_ready_documents).
 */

import { type Document, documentFailure, type ErrorBody } from "./api";

type Status = Document["status"];

/** 还在排队或处理中 (页面据此每隔几秒刷新一次); 失败的不算 */
export const isInFlight = (status: Status) => status === "pending" || status === "processing";

/** 一个知识库里文档的整体状态: 页面头部 (处理中标记、自动刷新)、提问框和学习页 (能不能用) 都看它 */
export type DocumentSummary = { total: number; ready: number; inFlight: boolean };

export function summarizeDocuments(items: Pick<Document, "status">[]): DocumentSummary {
  return {
    total: items.length,
    ready: items.filter((d) => d.status === "ready").length,
    inFlight: items.some((d) => isInFlight(d.status)),
  };
}

/**
 * 现在为什么不能提问 / 练习 (null = 能):
 *   empty     一份文档都没有: 引导上传
 *   indexing  有文档还在处理: 等一下, 好了自己出来
 *   failed    有文档, 但都没读成功: 重试或换一份
 */
export type LibraryBlocker = "empty" | "indexing" | "failed";

export function libraryBlocker({ total, ready, inFlight }: DocumentSummary): LibraryBlocker | null {
  if (ready > 0) return null;
  if (total === 0) return "empty";
  return inFlight ? "indexing" : "failed";
}

/**
 * 文档状态的「指纹」: 每份文档的 id 和状态拼成一串. 自动刷新先拿它和服务端的比, 变了才重新渲染
 * (新上传的、处理完的、失败的、删掉的都会让它变)
 */
export function statusKey(items: Pick<Document, "id" | "status">[]): string {
  return items
    .map((d) => `${d.id}:${d.status}`)
    .sort()
    .join(",");
}

/**
 * 页面头部概况里的文档统计: 文档数 (有没就绪的时候是「就绪数 / 总数」), 块数.
 * chunks 是检索的单位, 只有处理完的文档才有. 不算总大小: 用户关心有几份、能不能问
 */
export function documentCounts(items: Pick<Document, "status" | "stats">[]): { total: number; ready: number; chunks: number } {
  return {
    total: items.length,
    ready: items.filter((d) => d.status === "ready").length,
    chunks: items.reduce((n, d) => n + (d.stats?.chunks ?? 0), 0),
  };
}

/**
 * 处理失败的原因, 换成用户看得懂的一种:
 *   limit    后端记了给用户看的错误码 (比如字数超了): 用 limitMessage 出本地化的那句
 *   noText   文件里没有能读的文字 (多半是扫描版 PDF)
 *   missing  原文件找不到了: 重新上传
 *   other    其他: 照旧显示后端的原因
 */
export type FailureReason =
  | { kind: "limit"; failure: Pick<ErrorBody, "code" | "details"> }
  | { kind: "noText" }
  | { kind: "missing" }
  | { kind: "other"; error: string };

export function failureReason(doc: Pick<Document, "error" | "error_code" | "error_details">): FailureReason {
  const failure = documentFailure(doc);
  if (failure) return { kind: "limit", failure };
  const error = doc.error ?? "";
  if (/no text/i.test(error)) return { kind: "noText" };
  if (/file is missing/i.test(error)) return { kind: "missing" };
  return { kind: "other", error };
}

/**
 * 文档列表分两组: 没读成功的单独放在最上面 (要用户动手: 重试或删掉, 混在长列表里容易看漏), 其余照原顺序.
 * 公共资源库 (catalog, 访客只读): 访客处理不了, 不单独分组, 失败的照常留在列表里 (状态胶囊写着失败).
 */
export function groupDocuments<D extends Pick<Document, "status">>(docs: D[], { catalog = false }: { catalog?: boolean } = {}): { failed: D[]; rest: D[] } {
  if (catalog) return { failed: [], rest: docs };
  return { failed: docs.filter((d) => d.status === "failed"), rest: docs.filter((d) => d.status !== "failed") };
}

/**
 * 上手阶段: 只有「还没有任何文档」的时候才出引导.
 *   0      一个知识库都没有: 引导新建
 *   1      有知识库, 但一份文档都没有: 引导上传
 *   null   有文档了: 各页按自己的样子显示, 不再出引导
 */
export type OnboardingStep = 0 | 1 | null;

export function onboardingStep(libraries: { document_count: number }[]): OnboardingStep {
  if (libraries.length === 0) return 0;
  if (libraries.every((l) => l.document_count === 0)) return 1;
  return null;
}
