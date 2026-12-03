/**
 * 网页和手机 App 共用的接口封装: 一个接口只在这里写一遍 (2026-11-28 以前两边各写一份, 加一个接口要写两次).
 *
 * 两边各自建好带身份的请求客户端 (openapi-fetch), 传进 createEndpoints:
 *   网页   apps/web/src/lib/api/client.ts      带服务间密钥 + X-User-Id, 只在 Next.js 服务端用
 *   手机   apps/mobile/src/api/client.ts       带访问令牌, 过期自动续
 * 读的接口带 fresh: 网页传 "no-store" (不让 Next.js 缓存别人的数据), 手机不用传.
 *
 * 不放这里的: 跟平台有关的 (上传文件: 网页是 File, 手机是本机路径; 流式回答: 手机要用 expo/fetch),
 * 和只有一边用的接口. 那些留在各自的 client.ts.
 * 每个函数的第二个参数 (英文短句) 是出错时的说明, 进日志 / Sentry, 不给用户看.
 */

import type { Client } from "openapi-fetch";
import type { components, paths } from "./api-types";
import { unwrap, unwrapEmpty } from "./envelope";

type S = components["schemas"];

export function createEndpoints(client: Client<paths>, { fresh }: { fresh?: "no-store" } = {}) {
  // 读的接口都带上 (网页: 每次都向后端要最新的)
  const read = fresh ? { cache: fresh } : {};
  const kb = (kbId: string) => ({ path: { kb_id: kbId } });
  const doc = (docId: string) => ({ path: { doc_id: docId } });

  return {
    // - 知识库 -
    listKnowledgeBases: async () => unwrap(await client.GET("/knowledge-bases", read), "Loading libraries"),
    createKnowledgeBase: async (input: S["KnowledgeBaseCreate"]) =>
      unwrap(await client.POST("/knowledge-bases", { body: input }), "Creating library"),
    updateKnowledgeBase: async (kbId: string, patch: S["KnowledgeBaseUpdate"]) =>
      unwrap(await client.PATCH("/knowledge-bases/{kb_id}", { params: kb(kbId), body: patch }), "Updating library"),
    deleteKnowledgeBase: async (kbId: string) =>
      unwrapEmpty(await client.DELETE("/knowledge-bases/{kb_id}", { params: kb(kbId) }), "Deleting library"),
    listSuggestions: async (kbId: string) =>
      unwrap(await client.GET("/knowledge-bases/{kb_id}/suggestions", { params: kb(kbId), ...read }), "Loading suggestions"),
    getGraph: async (kbId: string) =>
      unwrap(await client.GET("/knowledge-bases/{kb_id}/graph", { params: kb(kbId), ...read }), "Loading concept map"),

    // - 文档 -
    listDocuments: async (kbId: string) =>
      unwrap(await client.GET("/knowledge-bases/{kb_id}/documents", { params: kb(kbId), ...read }), "Loading documents"),
    getDocument: async (docId: string) =>
      unwrap(await client.GET("/documents/{doc_id}", { params: doc(docId), ...read }), "Loading document"),
    getDocumentContent: async (docId: string) =>
      unwrap(await client.GET("/documents/{doc_id}/content", { params: doc(docId), ...read }), "Loading document content"),
    retryDocument: async (docId: string) => unwrap(await client.POST("/documents/{doc_id}/retry", { params: doc(docId) }), "Retry"),
    deleteDocument: async (docId: string) =>
      unwrapEmpty(await client.DELETE("/documents/{doc_id}", { params: doc(docId) }), "Deleting document"),
    /** 导入一个网页. created = false: 同一个网页 (同样的内容) 已经在这个知识库里了, 返回原来那份 */
    importWebPage: async (kbId: string, url: string) => {
      const result = await client.POST("/knowledge-bases/{kb_id}/documents/web", { params: kb(kbId), body: { url } });
      return { document: unwrap(result, "Import web page"), created: result.response.status === 201 };
    },

    /** 拍照和网页导入今天还剩多少 (入口旁边显示「今天还剩 7 / 10」). 只读, 不扣额度 */
    getImportQuotas: async () => unwrap(await client.GET("/import-quotas", {}), "Import quotas"),
    /** 首页卡片上的文件名: {知识库 id: 最新的几个文件名} */
    recentFiles: async () => unwrap(await client.GET("/recent-files", { ...read }), "Loading file names"),

    // - 公共知识库 (平台收录的开源文档): 目录、添加、移除. 提问、练习走普通的知识库接口 -
    listPublicLibraries: async () => unwrap(await client.GET("/public-libraries", read), "Loading public libraries"),
    listAddedLibraries: async () => unwrap(await client.GET("/public-libraries/added", read), "Loading public libraries"),
    /** 顶栏搜索: 名字里有这个词的知识库、文件名里有这个词的文档 (不搜正文) */
    searchTitles: async (q: string) => unwrap(await client.GET("/search", { ...read, params: { query: { q } } }), "Searching"),
    getPublicLibrary: async (kbId: string) =>
      unwrap(await client.GET("/public-libraries/{kb_id}", { ...read, params: kb(kbId) }), "Loading public library"),
    addPublicLibrary: async (kbId: string) =>
      unwrap(await client.PUT("/public-libraries/{kb_id}/membership", { params: kb(kbId) }), "Adding public library"),
    /** eraseRecords: 同时删掉我在这个库里的提问、练习、复习卡 (默认保留, 重新添加就回来) */
    removePublicLibrary: async (kbId: string, eraseRecords = false) =>
      unwrapEmpty(
        await client.DELETE("/public-libraries/{kb_id}/membership", {
          params: { path: { kb_id: kbId }, query: { erase_records: eraseRecords } },
        }),
        "Removing public library",
      ),

    // - 提问 -
    listAskHistory: async (kbId: string, before?: string, limit?: number) =>
      unwrap(
        await client.GET("/knowledge-bases/{kb_id}/history", { params: { path: { kb_id: kbId }, query: { before, limit } }, ...read }),
        "Loading history",
      ),

    // - 学习 -
    getLearnOverview: async (kbId: string) =>
      unwrap(await client.GET("/knowledge-bases/{kb_id}/learn", { params: kb(kbId), ...read }), "Loading learn overview"),
    getLearnSection: async (kbId: string, sectionId: string) =>
      unwrap(
        await client.GET("/knowledge-bases/{kb_id}/learn/sections/{section_id}", {
          params: { path: { kb_id: kbId, section_id: sectionId } },
          ...read,
        }),
        "Loading section",
      ),
    startLearnRound: async (kbId: string, input: S["LearnRoundCreate"]) =>
      unwrap(await client.POST("/knowledge-bases/{kb_id}/learn/rounds", { params: kb(kbId), body: input }), "Starting a round"),
    getLearnRound: async (roundId: string) =>
      unwrap(await client.GET("/learn/rounds/{round_id}", { params: { path: { round_id: roundId } }, ...read }), "Loading round"),
    answerLearnRound: async (roundId: string, input: S["LearnAnswer"]) =>
      unwrap(await client.POST("/learn/rounds/{round_id}/answer", { params: { path: { round_id: roundId } }, body: input }), "Answering"),
    /** 语音作答转出来的字, 让模型改掉明显的同音错字 */
    fixDictation: async (roundId: string, text: string) =>
      unwrap(
        await client.POST("/learn/rounds/{round_id}/dictation", { params: { path: { round_id: roundId } }, body: { text } }),
        "Fixing a dictated answer",
      ),
    generateReport: async (kbId: string, locale: "en" | "zh") =>
      unwrap(await client.POST("/knowledge-bases/{kb_id}/learn/reports", { params: kb(kbId), body: { locale } }), "Generating study report"),
    getLatestReport: async (kbId: string) =>
      unwrap(await client.GET("/knowledge-bases/{kb_id}/learn/reports/latest", { params: kb(kbId), ...read }), "Loading study report"),
    getLearnSettings: async () => unwrap(await client.GET("/me/learn-settings", read), "Loading learn settings"),
    saveLearnSettings: async (input: S["LearnSettingsUpdate"]) =>
      unwrap(await client.PUT("/me/learn-settings", { body: input }), "Saving learn settings"),
    // 关于你: 身份 + 主要用途 (后端 learner_profile 模块). answered=false 时首页弹「先认识一下你」; 整份替换, 全空 = 跳过
    getLearnerProfile: async () => unwrap(await client.GET("/me/learner-profile", read), "Loading about you"),
    saveLearnerProfile: async (input: S["LearnerProfileUpdate"]) =>
      unwrap(await client.PUT("/me/learner-profile", { body: input }), "Saving about you"),

    // - 我的: 资料, 模型, 用量 -
    getProfile: async () => unwrap(await client.GET("/me/profile", read), "Loading profile"),
    setNickname: async (nickname: string | null) =>
      unwrap(await client.PUT("/me/profile/nickname", { body: { nickname } }), "Saving nickname"),
    resetAvatar: async () => unwrap(await client.DELETE("/me/profile/avatar"), "Resetting avatar"),
    // 用 AI 之前的同意 (记在账号上, 手机和网页共用; 版本号在 @askfolio/core/consent)
    getAiConsent: async () => unwrap(await client.GET("/me/profile/ai-consent", read), "Loading consent"),
    setAiConsent: async (version: string) => unwrap(await client.PUT("/me/profile/ai-consent", { body: { version } }), "Saving consent"),
    getLlmSettings: async () => unwrap(await client.GET("/me/llm-settings", read), "Loading settings"),
    getUsage: async () => unwrap(await client.GET("/me/usage", read), "Loading usage"),
    // 星星 (features.stars): 余额, 和「怎么多拿」里下一个里程碑还差多少
    getStars: async () => unwrap(await client.GET("/me/stars", read), "Loading stars"),
    // 买完加油包: 交 StoreKit 2 交易的 JWS, 后端验过签名后加进「购买」(同一笔重复交只加一次)
    redeemStarPurchase: async (signedTransaction: string) =>
      unwrap(await client.POST("/me/stars/purchases", { body: { signed_transaction: signedTransaction } }), "Redeeming star pack"),
    // - 间隔重复复习 (后端 app/modules/learn/review/) 和每日计划「今天」(app/modules/agenda/): 网页和手机共用 -
    getReviewDeck: async (kbId: string) =>
      unwrap(await client.GET("/knowledge-bases/{kb_id}/review", { params: { path: { kb_id: kbId } }, ...read }), "Loading review cards"),
    reviewCard: async (cardId: string, body: components["schemas"]["ReviewAnswer"]) =>
      unwrap(await client.POST("/review/cards/{card_id}", { params: { path: { card_id: cardId } }, body }), "Reviewing a card"),
    /** 「今天」: 各知识库今天到期多少张复习卡片、大约几分钟、后台 Agent 写的一句提醒 */
    getToday: async () => unwrap(await client.GET("/me/today", read), "Loading today"),
    refreshToday: async () => unwrap(await client.POST("/me/today/refresh"), "Refreshing today"),
    getNextMilestones: async () => unwrap(await client.GET("/me/learn/milestones/next", read), "Loading next milestones"),
    deleteAccount: async () => unwrapEmpty(await client.DELETE("/me"), "Deleting account"),

    // - 记忆 -
    listMemories: async () => unwrap(await client.GET("/me/memories", read), "Loading memories"),
    editMemory: async (id: string, text: string) =>
      unwrapEmpty(await client.PATCH("/me/memories/{memory_id}", { params: { path: { memory_id: id } }, body: { text } }), "Editing memory"),
    forgetMemory: async (id: string) =>
      unwrapEmpty(await client.DELETE("/me/memories/{memory_id}", { params: { path: { memory_id: id } } }), "Forgetting memory"),
    forgetAllMemories: async () => unwrapEmpty(await client.DELETE("/me/memories"), "Forgetting all memories"),
    consolidateMemories: async () => unwrap(await client.POST("/me/memories/consolidate"), "Updating memories"),
    getMemorySettings: async () => unwrap(await client.GET("/me/memory-settings", read), "Loading memory settings"),
    setMemoryEnabled: async (enabled: boolean) =>
      unwrap(await client.PUT("/me/memory-settings", { body: { enabled } }), "Saving memory settings"),
  };
}

export type Endpoints = ReturnType<typeof createEndpoints>;
