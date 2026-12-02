/**
 * 用 AI 之前征得同意 (App Store 审核指南 5.1.2(i): 把个人数据发给第三方 AI 前, 要说清楚并让用户明确同意).
 * 同意记在账号上 (后端 GET / PUT /me/profile/ai-consent): 手机或电脑同意一次, 两边都算.
 *
 *   手机   登录后第一次进 App 先看一整页说明 (app/ai-consent.tsx), 同意了才进
 *   网页   不拦着浏览; 第一次真正用到 AI (发问、开练习、上传、生成报告) 时弹窗 (2026-12-02 定稿 W2)
 *
 * 说明的内容变了 (比如换了模型服务商、多发了一种数据), 把 AI_CONSENT_VERSION 加一: 旧版本不算数, 所有人下次再同意一次.
 *   2: 加了拍照上传 (整页照片发给 Gemini 识别), 2026-11-25
 *   3: 加了入库审核 (文档发给 OpenAI 查违法内容), 2026-11-27
 */

export const AI_CONSENT_VERSION = "3";

/** 账号上记的版本是不是现在这一版 (null = 还没同意过) */
export const hasAiConsent = (version: string | null | undefined) => version === AI_CONSENT_VERSION;

/** 网页弹窗主按钮写什么: 同意后接着做的那件事 */
export type AiAction = "ask" | "learn" | "upload" | "report";
