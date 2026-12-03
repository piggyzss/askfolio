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
  type LlmSettings,
  type components,
  type paths,
  type ProfileSettings,
  toErrorBody,
  unwrap,
  unwrapEmpty,
} from "@askfolio/core/api";

import createClient from "openapi-fetch";
import { createEndpoints } from "@askfolio/core/api/endpoints";
import { Platform } from "react-native";
import { API_URL } from "@/config";
import { loadRefreshToken, saveRefreshToken } from "@/auth/storage";
import { createTokenKeeper } from "./tokens";

type LlmProvider = LlmSettings["providers"][number]["id"];

/** 不带令牌: 登录 / 续期 / 退出这几个 /session/* 接口, 和一打开就问的 /app/config */
const open = createClient<paths>({ baseUrl: API_URL });

// 拆外壳 + 把错误变成 ApiError: 和网页同一个 unwrap (@askfolio/core/api 的 envelope.ts)
export { unwrap };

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
 * 带令牌发一次请求, 三种发法 (普通接口的 fetch, 上传的 XMLHttpRequest, 提问的 expo/fetch) 共用这一套:
 * 内存里还没有访问令牌 (App 刚打开) 先续一次; 结果是「访问令牌过期」(4010502) 就续一次再发, 只重发一次.
 * 续不了 = 登录失效, tokens 会通知界面回登录页. send 每次调用都要现取令牌; expired 说怎么从结果里看出令牌过期.
 */
async function withRenewal<R>(send: () => Promise<R>, expired: (result: R) => Promise<boolean> | boolean): Promise<R> {
  if (!tokens.accessToken()) await tokens.renew().catch(() => null);
  const first = await send();
  if (!(await expired(first))) return first;
  return (await tokens.renew().catch(() => null)) ? send() : first;
}

/** fetch 的响应: 401 且错误码是访问令牌过期 */
async function responseExpired(response: Response): Promise<boolean> {
  if (response.status !== 401) return false;
  const body = (await response.clone().json().catch(() => null)) as { code?: number } | null;
  return body?.code === ErrorCode.ACCESS_TOKEN_INVALID;
}

async function authedFetch(request: Request): Promise<Response> {
  const retry = request.clone(); // 请求体只能读一次, 重发要用副本
  let sent = 0;
  return withRenewal(() => fetch(withToken(sent++ === 0 ? request : retry)), responseExpired);
}

/** 带令牌: 其余所有接口 */
export const api = createClient<paths>({ baseUrl: API_URL, fetch: authedFetch });

// 网页和手机共用的接口封装 (@askfolio/core/api/endpoints): 一个接口只写一遍. 这里只剩手机自己才有的接口,
// 和在共用的基础上多做一步的 (改了资料通知页面、注销后清令牌、语音改字失败时原样返回)
const shared = createEndpoints(api);
export const {
  listKnowledgeBases,
  createKnowledgeBase,
  updateKnowledgeBase,
  deleteKnowledgeBase,
  listSuggestions,
  getGraph,
  listDocuments,
  getDocument,
  getDocumentContent,
  retryDocument,
  deleteDocument,
  importWebPage,
  listPublicLibraries,
  listAddedLibraries,
  addPublicLibrary,
  removePublicLibrary,
  getImportQuotas,
  getLearnOverview,
  getLearnSection,
  startLearnRound,
  getLearnRound,
  answerLearnRound,
  generateReport,
  getLatestReport,
  getLearnSettings,
  saveLearnSettings,
  getLearnerProfile,
  saveLearnerProfile,
  getProfile,
  getAiConsent,
  setAiConsent,
  getLlmSettings,
  getUsage,
  getStars,
  getReviewDeck,
  reviewCard,
  getToday,
  redeemStarPurchase,
  getNextMilestones,
  listMemories,
  editMemory,
  forgetMemory,
  forgetAllMemories,
  consolidateMemories,
  getMemorySettings,
  setMemoryEnabled,
} = shared;

/** 问答历史: 手机上一次取 20 条 (往下滑再取下一页) */
export function listAskHistory(kbId: string, before?: string) {
  return shared.listAskHistory(kbId, before, 20);
}

/** 语音作答说完后: 对照题目和原文改掉听错的字 (中英混说时英文术语常被听成汉字); 失败时原样返回 */
export async function fixDictation(roundId: string, text: string): Promise<string> {
  try {
    return (await shared.fixDictation(roundId, text)).text;
  } catch {
    return text;
  }
}

/**
 * 上传文件 (文档, 头像) 用 XMLHttpRequest, 不用 fetch:
 * Expo (SDK 58) 把全局的 fetch 换成了自己的 expo/fetch, 它不认 React Native 的「表单里放 {uri, name, type}」写法
 * (直接在手机本地抛 Unsupported FormDataPart implementation, 请求根本没发出去). React Native 自带的 XMLHttpRequest 没被换掉,
 * 它原生支持这种写法 (系统自己按路径读文件). 令牌的处理和别的请求一样 (withRenewal).
 * makeForm 每次发都重新建一份表单 (重发时不能复用已经发过的那份).
 */
async function uploadForm<T>(method: "POST" | "PUT", path: string, makeForm: () => FormData): Promise<T> {
  const send = () =>
    new Promise<{ status: number; body: unknown }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, API_URL + path);
      const access = tokens.accessToken();
      if (access) xhr.setRequestHeader("Authorization", `Bearer ${access}`);
      xhr.onload = () => {
        let body: unknown = null;
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          body = null;
        }
        resolve({ status: xhr.status, body });
      };
      xhr.onerror = () => reject(new TypeError("Network request failed"));
      xhr.send(makeForm());
    });
  const result = await withRenewal(send, (r) => r.status === 401 && (r.body as { code?: number } | null)?.code === ErrorCode.ACCESS_TOKEN_INVALID);
  const body = result.body as { data?: T } | null;
  if (result.status >= 200 && result.status < 300 && body && "data" in body) return body.data as T;
  throw new ApiError(result.status, toErrorBody(body, result.status));
}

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

/** 拍照上传的文档: 第 n 页照片 (从 1 数). Image 的 source 可以带请求头, 和头像一样带上令牌 */
export function documentPhotoSource(docId: string, page: number) {
  const access = tokens.accessToken();
  return {
    uri: `${API_URL}/documents/${encodeURIComponent(docId)}/photos/${page}`,
    headers: access ? { Authorization: `Bearer ${access}` } : undefined,
  };
}

/** 原文件 (PDF) 的下载地址和请求头: 下载到本机后交给系统预览 (features/documents/preview.ts) */
export async function documentFileRequest(docId: string) {
  if (!tokens.accessToken()) await tokens.renew().catch(() => null);
  const access = tokens.accessToken();
  return {
    url: `${API_URL}/documents/${encodeURIComponent(docId)}/file`,
    headers: access ? { Authorization: `Bearer ${access}` } : ({} as Record<string, string>),
  };
}

/**
 * 上传一个文件到知识库. uri: 系统文件选择器给的本机文件 (已经拷进 App 的缓存);
 * React Native 的 FormData 收 {uri, name, type}, 由系统去读文件 (和上传头像一样).
 * 格式和大小由后端检查 (不支持 / 太大 / 重复都是带错误码的 4xx).
 */
export async function uploadDocument(kbId: string, file: { uri: string; name: string; mimeType?: string; file?: File }) {
  return uploadForm<components["schemas"]["Resp_Document_"]["data"]>("POST", `/knowledge-bases/${encodeURIComponent(kbId)}/documents`, () => {
    const form = new FormData();
    // 网页预览里选择器直接给浏览器的 File; 手机上只有本机路径, 用 {uri, name, type} 让系统去读
    if (file.file) form.append("file", file.file, file.name);
    else form.append("file", { uri: file.uri, name: file.name, type: file.mimeType ?? "application/octet-stream" } as unknown as Blob);
    return form;
  });
}

/** 拍照上传: 识别一页照片 (JPEG), 返回识别出的文字 (草稿, 用户逐页确认前不进知识库). 同步完成, 一页几秒 */
export async function addPhotoPage(kbId: string, uri: string) {
  // 网页预览里照片是浏览器的 blob: / data: 地址, 浏览器的 FormData 不认 {uri, name, type} (会当成一段文字发出去):
  // 先读成 Blob 再放进表单. 手机上照旧给本机路径, 由系统去读
  const blob = Platform.OS === "web" ? await (await fetch(uri)).blob() : null;
  return uploadForm<components["schemas"]["PhotoPage"]>("POST", `/knowledge-bases/${encodeURIComponent(kbId)}/photo-pages`, () => {
    const form = new FormData();
    if (blob) form.append("file", blob, "page.jpg");
    else form.append("file", { uri, name: "page.jpg", type: "image/jpeg" } as unknown as Blob);
    return form;
  });
}

/** 拍照上传: 逐页确认完, 拼成一份文档放进知识库 (之后和普通上传一样在后台处理) */
export async function createPhotoDocument(kbId: string, title: string, pages: { id: string; text: string }[]) {
  return unwrap(await api.POST("/knowledge-bases/{kb_id}/documents/photos", { params: { path: { kb_id: kbId } }, body: { title, pages } }));
}

// - 记忆: Folio 记得的事 (目标、学习习惯、总是出错的地方; 后端 memory 模块). 「我的」→ Preferences → 记忆 (app/memory.tsx) -

export async function setAnswerPreferences(answer: AnswerPreferences) {
  return unwrap(await api.PATCH("/me/llm-settings", { body: { answer } }));
}

/** 生成参数 (temperature, 回答长度上限): 整组传, null = 用模型自己的默认值 */
export async function setGeneration(generation: { temperature: number | null; max_output_tokens: number | null }) {
  return unwrap(await api.PATCH("/me/llm-settings", { body: { generation } }));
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
  return withRenewal(send, responseExpired);
}

/** 自适应的一轮: 后台准备下一步的推送 (SSE). 和 askStream 一样用 expo/fetch, 响应体能边到边读 */
export async function roundEvents(roundId: string, signal: AbortSignal): Promise<Response> {
  const { fetch: streamFetch } = await import("expo/fetch");
  const send = () =>
    streamFetch(`${API_URL}/learn/rounds/${encodeURIComponent(roundId)}/events`, {
      headers: { Accept: "text/event-stream", Authorization: `Bearer ${tokens.accessToken() ?? ""}` },
      signal,
    }) as unknown as Promise<Response>;
  return withRenewal(send, responseExpired);
}

// - 学习: 一轮练习 (一张 LangGraph 图, 状态在后端: 中途离开, 下次接着做. 见 docs/learn-loop.md) -

// - 个人资料 (「我的」): 昵称和头像. 改完把新的用户资料交给 tokens, 界面各处 (学习页右上角的头像) 跟着换 -

function updated(profile: ProfileSettings) {
  tokens.updateUser(profile.user);
  return profile;
}

export async function setNickname(nickname: string | null) {
  return updated(await shared.setNickname(nickname));
}

export async function resetAvatar() {
  return updated(await shared.resetAvatar());
}

/** 注销账号: 后端删掉这个用户的全部数据; 之后本机的令牌也清掉 (刷新令牌在后端已经没了, 不用再调退出接口) */
export async function deleteAccount() {
  await shared.deleteAccount();
  await tokens.clear();
}

/** uri: 本机图片 (已经裁好缩好的 JPEG). React Native 的 FormData 收 {uri, name, type}, 由系统去读文件 */
export async function uploadAvatar(uri: string) {
  return updated(
    await uploadForm<components["schemas"]["Resp_ProfileSettings_"]["data"]>("PUT", "/me/profile/avatar", () => {
      const form = new FormData();
      form.append("file", { uri, name: "avatar.jpg", type: "image/jpeg" } as unknown as Blob);
      return form;
    }),
  );
}

/** 扫码登录网页 (流程见后端 app/modules/auth/services/qr.py): 扫到了 → 返回网页的设备描述, 给确认页看 */
export async function scanQrLogin(id: string) {
  return unwrap(await api.POST("/qr/{qr_id}/scan", { params: { path: { qr_id: id } } }));
}

/** 确认: 网页以当前这个账号登录 */
export async function approveQrLogin(id: string) {
  unwrapEmpty(await api.POST("/qr/{qr_id}/approve", { params: { path: { qr_id: id } } }));
}

/** 不是我: 网页显示「已在手机上取消」 */
export async function rejectQrLogin(id: string) {
  unwrapEmpty(await api.POST("/qr/{qr_id}/reject", { params: { path: { qr_id: id } } }));
}

/** 自己上传的头像: 后端地址 + 带令牌的请求头 (Image 的 source 可以带 headers). version 变了地址就变, 不会显示旧图 */
export function uploadedAvatarSource(version: number) {
  const access = tokens.accessToken();
  return {
    uri: `${API_URL}/me/profile/avatar?v=${version}`,
    headers: access ? { Authorization: `Bearer ${access}` } : undefined,
  };
}

/** 一打开就问 (不用登录): 最低版本, 哪些功能开着 (src/features/app-config) */
export async function getAppConfig() {
  return unwrap(await open.GET("/app/config"));
}
