/**
 * 前后端契约 (三端共用): 后端 OpenAPI 生成的类型, 常用的数据形状, 错误码和错误文案.
 *
 * api-types.ts / error-codes.ts / openapi.json 由 `pnpm gen:api` (在 apps/web 里跑) 从后端生成, 不要手改.
 * 发请求的客户端不在这里: 网页经过 Next.js 服务端 (带服务间密钥, apps/web/src/lib/api/client.ts),
 * 手机 App 直接调后端 (带访问令牌, apps/mobile/src/api/), 两边只共用类型和错误处理.
 */

import type { components } from "./api-types";

export type { components, paths } from "./api-types";
export * from "./envelope";
export * from "./errors";
export * from "./limits";

// 对外的类型直接取自生成的 schema, 页面代码不需要知道 api-types.ts 的存在
export type KnowledgeBase = components["schemas"]["KnowledgeBase"];
export type Document = components["schemas"]["Document"];
export type DocumentStatus = Document["status"];
export type DocumentContent = components["schemas"]["DocumentContent"];
export type Visibility = KnowledgeBase["visibility"];
export type LlmSettings = components["schemas"]["LlmSettings"];
export type ProfileSettings = components["schemas"]["ProfileSettings"];
export type AnswerPreferences = components["schemas"]["AnswerPreferences"];
export type GenerationSettings = components["schemas"]["GenerationSettings"];
export type UsageSummary = components["schemas"]["UsageSummary"];
export type AskHistoryItem = components["schemas"]["AskHistoryItem"];
export type AnswerSource = components["schemas"]["AnswerSource"];
export type KnowledgeGraph = components["schemas"]["KnowledgeGraph"];
export type LearnOverview = components["schemas"]["LearnOverview"];
export type LearnSectionDetail = components["schemas"]["LearnSectionDetail"];
export type LearnRound = components["schemas"]["LearnRound"];
export type LearnQuestion = components["schemas"]["LearnQuestion"];
export type LearnFeedback = components["schemas"]["LearnFeedback"];
export type LearnFollowUp = components["schemas"]["LearnFollowUp"];
export type LearnGoal = components["schemas"]["LearnGoal"];
export type LearnLesson = components["schemas"]["LearnLesson"];
export type LearnMilestone = components["schemas"]["LearnMilestone"];
export type LearnRoundCreate = components["schemas"]["LearnRoundCreate"];
export type LearnAnswer = components["schemas"]["LearnAnswer"];
export type LearnReport = components["schemas"]["LearnReport"];
export type LearnSource = components["schemas"]["LearnSource"];
export type SignedInUser = components["schemas"]["SignedInUser"];
export type TokenPair = components["schemas"]["TokenPair"];
export type LearnerProfile = components["schemas"]["LearnerProfile"];
export type LearnerProfileUpdate = components["schemas"]["LearnerProfileUpdate"];
export type PublicLibrary = components["schemas"]["PublicLibrary"];
export type PublicLibraryList = components["schemas"]["PublicLibraryList"];
export type SearchResults = components["schemas"]["SearchResults"];
export type CatalogInfo = components["schemas"]["CatalogInfo"];
