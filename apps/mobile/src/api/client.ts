/**
 * App 调后端的唯一出口. 和网页的 apps/web/src/lib/api/client.ts 对应, 但鉴权完全不同:
 *   网页: 经过 Next.js 服务端, 带服务间密钥 + X-User-Id
 *   App:  直接调后端, 带访问令牌 (Authorization: Bearer), 过期了自动续一次再重发
 * 类型和错误处理两边共用 (@askfolio/core/api).
 */

import { ApiError, ErrorCode, type paths, toErrorBody } from "@askfolio/core/api";
import createClient from "openapi-fetch";
import { API_URL } from "@/config";
import { loadRefreshToken, saveRefreshToken } from "@/auth/storage";
import { createTokenKeeper } from "./tokens";

/** 不带令牌: 登录 / 续期 / 退出这几个 /session/* 接口 */
const open = createClient<paths>({ baseUrl: API_URL });

export function unwrap<T>(result: { data?: { data: T }; error?: unknown; response: Response }): T {
  if (result.error !== undefined || result.data === undefined) {
    throw new ApiError(result.response.status, toErrorBody(result.error, result.response.status));
  }
  return result.data.data;
}

export const tokens = createTokenKeeper(
  { load: loadRefreshToken, save: saveRefreshToken },
  async (refreshToken) => unwrap(await open.POST("/session/refresh", { body: { refresh_token: refreshToken } })),
);

function withToken(request: Request): Request {
  const access = tokens.accessToken();
  if (access) request.headers.set("Authorization", `Bearer ${access}`);
  return request;
}

/**
 * 带令牌发请求. 内存里还没有访问令牌 (App 刚打开) 先续一次;
 * 收到 4010502 (访问令牌过期) 续一次再重发, 只重发一次. 续不了 = 登录失效, tokens 会通知界面回登录页.
 */
async function authedFetch(request: Request): Promise<Response> {
  const retry = request.clone(); // 请求体只能读一次, 重发要用副本
  if (!tokens.accessToken()) await tokens.renew().catch(() => null);
  const response = await fetch(withToken(request));
  if (response.status !== 401) return response;
  const body = (await response.clone().json().catch(() => null)) as { code?: number } | null;
  if (body?.code !== ErrorCode.ACCESS_TOKEN_INVALID) return response;
  const renewed = await tokens.renew().catch(() => null);
  return renewed ? fetch(withToken(retry)) : response;
}

/** 带令牌: 其余所有接口 */
export const api = createClient<paths>({ baseUrl: API_URL, fetch: authedFetch });

// - 登录 (结果交给 tokens.accept, 由它存刷新令牌, 通知界面) -

export async function sendPhoneCode(phone: string) {
  return unwrap(await open.POST("/session/phone/code", { body: { phone } }));
}

export async function signInWithPhone(phone: string, code: string) {
  return tokens.accept(unwrap(await open.POST("/session/phone", { body: { phone, code } })));
}

export async function signInWithCode(code: string, codeVerifier: string) {
  return tokens.accept(unwrap(await open.POST("/session/code", { body: { code, code_verifier: codeVerifier } })));
}

export async function signInWithApple(identityToken: string, nonce: string, name: string | null) {
  return tokens.accept(
    unwrap(await open.POST("/session/apple", { body: { identity_token: identityToken, nonce, name } })),
  );
}

/** 退出: 先作废服务器上的刷新令牌 (失败也照样退出本机), 再清本机 */
export async function signOut() {
  const refreshToken = await loadRefreshToken();
  if (refreshToken) await open.POST("/session/sign-out", { body: { refresh_token: refreshToken } }).catch(() => null);
  await tokens.clear();
}

// - 业务接口 -

export async function getMe() {
  return unwrap(await api.GET("/me"));
}

export async function listKnowledgeBases() {
  return unwrap(await api.GET("/knowledge-bases"));
}

/** 一个知识库的 Learn 总览: 文档 → 章节 (带软状态), 没做完的那一轮 */
export async function getLearnOverview(kbId: string) {
  return unwrap(await api.GET("/knowledge-bases/{kb_id}/learn", { params: { path: { kb_id: kbId } } }));
}
