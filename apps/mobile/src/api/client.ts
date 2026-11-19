/**
 * App 调后端的唯一出口. 和网页的 apps/web/src/lib/api/client.ts 对应, 但鉴权完全不同:
 *   网页: 经过 Next.js 服务端, 带服务间密钥 + X-User-Id
 *   App:  直接调后端, 带访问令牌 (Authorization: Bearer), 过期了自动续一次再重发
 * 类型和错误处理两边共用 (@askfolio/core/api).
 */

import {
  type AnswerPreferences,
  ApiError,
  ErrorCode,
  type LearnAnswer,
  type LearnRoundCreate,
  type LlmSettings,
  type paths,
  type ProfileSettings,
  toErrorBody,
} from "@askfolio/core/api";

type LlmProvider = LlmSettings["providers"][number]["id"];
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

export async function createKnowledgeBase(body: { name: string; description: string; visibility: "private" | "public" }) {
  return unwrap(await api.POST("/knowledge-bases", { body }));
}

export async function listDocuments(kbId: string) {
  return unwrap(await api.GET("/knowledge-bases/{kb_id}/documents", { params: { path: { kb_id: kbId } } }));
}

/** 文档的规范文本 (索引用的那份): 出处的字符区间就是在它上面算的, 看原文时照它高亮 */
export async function getDocumentContent(docId: string) {
  return unwrap(await api.GET("/documents/{doc_id}/content", { params: { path: { doc_id: docId } } }));
}

export async function getDocument(docId: string) {
  return unwrap(await api.GET("/documents/{doc_id}", { params: { path: { doc_id: docId } } }));
}

/**
 * 上传一个文件到知识库. uri: 系统文件选择器给的本机文件 (已经拷进 App 的缓存);
 * React Native 的 FormData 收 {uri, name, type}, 由系统去读文件 (和上传头像一样).
 * 格式和大小由后端检查 (不支持 / 太大 / 重复都是带错误码的 4xx).
 */
export async function uploadDocument(kbId: string, file: { uri: string; name: string; mimeType?: string; file?: File }) {
  return unwrap(
    await api.POST("/knowledge-bases/{kb_id}/documents", {
      params: { path: { kb_id: kbId } },
      body: { file: file.uri },
      bodySerializer: () => {
        const form = new FormData();
        // 网页预览里选择器直接给浏览器的 File; 手机上只有本机路径, 用 {uri, name, type} 让系统去读
        if (file.file) form.append("file", file.file, file.name);
        else form.append("file", { uri: file.uri, name: file.name, type: file.mimeType ?? "application/octet-stream" } as unknown as Blob);
        return form;
      },
    }),
  );
}

/** 提问框下面的建议问题 (从文档里出的, 后端检索验证过); 取不到就用通用的几句 */
export async function listSuggestions(kbId: string) {
  return unwrap(await api.GET("/knowledge-bases/{kb_id}/suggestions", { params: { path: { kb_id: kbId } } }));
}

/** 模型设置: 「我的」里显示免费回答还剩几次, 改回答语言 */
export async function getLlmSettings() {
  return unwrap(await api.GET("/me/llm-settings"));
}

export async function setAnswerPreferences(answer: AnswerPreferences) {
  return unwrap(await api.PATCH("/me/llm-settings", { body: { answer } }));
}

/** 先用谁: false = 先用免费回答, 用完自动换成自己的 key; true = 一直用自己的 key */
export async function setPreferOwnKey(preferOwnKey: boolean) {
  return unwrap(await api.PATCH("/me/llm-settings", { body: { prefer_own_key: preferOwnKey } }));
}

/** 存自己的 key: 后端会先用它真的请求一次, 通过了才存 (服务商拒绝 = USER_LLM_REJECTED). apiKey 为 null = 沿用已存的那把 (同一个服务商时) */
export async function saveCredential(body: { provider: LlmProvider; model: string; api_key: string | null }) {
  return unwrap(await api.PUT("/me/llm-settings/credential", { body }));
}

export async function removeCredential() {
  return unwrap(await api.DELETE("/me/llm-settings/credential"));
}

/** 这个月 (UTC) 回答了几次, 用了多少 token: 免费回答和自己的 key 分开 */
export async function getUsage() {
  return unwrap(await api.GET("/me/usage"));
}

/**
 * 提问: 后端用 SSE 一段段推回答 (见 features/ask/use-ask.ts). 要读流, 所以不走 openapi-fetch,
 * 用 Expo 的 fetch (expo/fetch: 响应体可以边到边读; React Native 自带的 fetch 要等全部到齐).
 * 令牌的处理和 authedFetch 一样: 没有先续, 过期续一次再重发.
 */
export async function askStream(kbId: string, question: string, signal: AbortSignal): Promise<Response> {
  const { fetch: streamFetch } = await import("expo/fetch");
  const send = () =>
    streamFetch(`${API_URL}/knowledge-bases/${encodeURIComponent(kbId)}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream", Authorization: `Bearer ${tokens.accessToken() ?? ""}` },
      body: JSON.stringify({ question }),
      signal,
    }) as unknown as Promise<Response>;
  if (!tokens.accessToken()) await tokens.renew().catch(() => null);
  const response = await send();
  if (response.status !== 401) return response;
  const body = (await response.clone().json().catch(() => null)) as { code?: number } | null;
  if (body?.code !== ErrorCode.ACCESS_TOKEN_INVALID) return response;
  return (await tokens.renew().catch(() => null)) ? send() : response;
}

// - 学习: 一轮练习 (一张 LangGraph 图, 状态在后端: 中途离开, 下次接着做. 见 docs/learn-loop.md) -

/** 开一轮: 练什么 (一节 / 一份文档 / 混合 / 从提问来的一问) + 题型设置. 后端当场出题, 要几秒钟 */
export async function startRound(kbId: string, body: LearnRoundCreate) {
  return unwrap(await api.POST("/knowledge-bases/{kb_id}/learn/rounds", { params: { path: { kb_id: kbId } }, body }));
}

/** 交一次答案: index 是这一题的序号 (后端用它挡住连点两下), follow_up = 这是在回答追问 */
export async function answerRound(roundId: string, body: LearnAnswer) {
  return unwrap(await api.POST("/learn/rounds/{round_id}/answer", { params: { path: { round_id: roundId } }, body }));
}

/** 读一轮现在的状态 (接着做没做完的那一轮) */
export async function getRound(roundId: string) {
  return unwrap(await api.GET("/learn/rounds/{round_id}", { params: { path: { round_id: roundId } } }));
}

/** 语音作答说完后: 对照题目和原文改掉听错的字 (中英混说时英文术语常被听成汉字); 失败时原样返回 */
export async function fixDictation(roundId: string, text: string): Promise<string> {
  try {
    return unwrap(await api.POST("/learn/rounds/{round_id}/dictation", { params: { path: { round_id: roundId } }, body: { text } })).text;
  } catch {
    return text;
  }
}

/** 最近一份学习报告; 还没生成过是 null */
export async function getLatestReport(kbId: string) {
  return unwrap(await api.GET("/knowledge-bases/{kb_id}/learn/reports/latest", { params: { path: { kb_id: kbId } } }));
}

/** 生成一份学习报告 (数字后端算, 点评用界面语言写, 存一份快照) */
export async function generateReport(kbId: string, locale: "en" | "zh") {
  return unwrap(await api.POST("/knowledge-bases/{kb_id}/learn/reports", { params: { path: { kb_id: kbId } }, body: { locale } }));
}

/** 一个知识库的 Learn 总览: 文档 → 章节 (带软状态), 没做完的那一轮 */
export async function getLearnOverview(kbId: string) {
  return unwrap(await api.GET("/knowledge-bases/{kb_id}/learn", { params: { path: { kb_id: kbId } } }));
}

// - 个人资料 (「我的」): 昵称和头像. 改完把新的用户资料交给 tokens, 界面各处 (学习页右上角的头像) 跟着换 -

function updated(profile: ProfileSettings) {
  tokens.updateUser(profile.user);
  return profile;
}

export async function getProfile() {
  return unwrap(await api.GET("/me/profile"));
}

export async function setNickname(nickname: string | null) {
  return updated(unwrap(await api.PUT("/me/profile/nickname", { body: { nickname } })));
}

/** uri: 本机图片 (已经裁好缩好的 JPEG). React Native 的 FormData 收 {uri, name, type}, 由系统去读文件 */
export async function uploadAvatar(uri: string) {
  return updated(
    unwrap(
      await api.PUT("/me/profile/avatar", {
        body: { file: uri },
        bodySerializer: () => {
          const form = new FormData();
          form.append("file", { uri, name: "avatar.jpg", type: "image/jpeg" } as unknown as Blob);
          return form;
        },
      }),
    ),
  );
}

export async function resetAvatar() {
  return updated(unwrap(await api.DELETE("/me/profile/avatar")));
}

/** 自己上传的头像: 后端地址 + 带令牌的请求头 (Image 的 source 可以带 headers). version 变了地址就变, 不会显示旧图 */
export function uploadedAvatarSource(version: number) {
  const access = tokens.accessToken();
  return {
    uri: `${API_URL}/me/profile/avatar?v=${version}`,
    headers: access ? { Authorization: `Bearer ${access}` } : undefined,
  };
}
