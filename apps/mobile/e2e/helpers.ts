/**
 * 手机端 e2e 的准备工作: 让网页预览以测试用户的身份登录 (和 App 一样拿令牌), 跳过介绍页和 AI 同意页.
 * 造数据 (清空、建知识库、传文档) 直接用网页 e2e 的那几个函数: 都是调后端接口, 和哪一端无关.
 */

import { createHash, randomBytes } from "node:crypto";
import type { APIRequestContext, BrowserContext } from "@playwright/test";
import { API_URL, headers } from "../../web/e2e/helpers";

export { API_URL, createKnowledgeBase, resetUser, uploadDocument, waitUntilReady } from "../../web/e2e/helpers";

/**
 * 和 App 真实的登录方式之一一样拿令牌: 已登录的一方 (这里是测试, 冒充网页) 要一个一次性登录码,
 * App 拿登录码 + 自己留着的 code_verifier 换令牌 (PKCE). 换到的刷新令牌放进网页预览的存储里, App 打开就是登录状态.
 */
export async function signIn(context: BrowserContext, request: APIRequestContext) {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const codeRes = await request.post(`${API_URL}/auth/app-codes`, { headers: headers(), data: { code_challenge: challenge } });
  const { code } = ((await codeRes.json()) as { data: { code: string } }).data;
  const tokenRes = await request.post(`${API_URL}/session/code`, { data: { code, code_verifier: verifier } });
  const { refresh_token } = ((await tokenRes.json()) as { data: { refresh_token: string } }).data;
  await context.addInitScript((token) => {
    localStorage.setItem("askfolio.refresh_token", token);
    localStorage.setItem("askfolio.intro-seen", "1"); // 看过介绍页
    localStorage.setItem("askfolio.ai-consent", "3"); // 同意过 AI (版本号见 src/features/consent/ai-consent.tsx)
    localStorage.setItem("askfolio.stars-intro-seen", "1"); // 看过星星的第一次介绍 (features/stars/intro.tsx)
  }, refresh_token);
}
