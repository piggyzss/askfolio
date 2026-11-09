/**
 * 跨 feature 共用的类型 (src/types/ 的规则见 docs/codemap.md "前端目录规则"):
 *   只放类型声明, 不放函数和常量; 只收被两个及以上 feature 用到的类型.
 *   API 返回的实体 (KnowledgeBase, Document...) 不在这里 - 它们是 API 契约, 跟着 lib/api/client.ts.
 */

/** 一个知识库里文档的整体状态. 由 features/documents 计算, features/ask 用来决定能不能提问 */
export type DocumentSummary = { total: number; ready: number; inFlight: boolean };
