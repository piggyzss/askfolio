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
  type LearnerProfileUpdate,
  type LearnRoundCreate,
  type LlmSettings,
  type components,
  type paths,
  type ProfileSettings,
  toErrorBody,
  unwrap,
  unwrapEmpty,
} from "@askfolio/core/api";

import type { Purpose } from "@askfolio/core/learner-profile";
import createClient from "openapi-fetch";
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

export async function listKnowledgeBases() {
  return unwrap(await api.GET("/knowledge-bases"));
}

/** purpose: 用来做什么 (备考 / 面试 / 学新知识 / 工作查资料); 不传 = 跟着「关于你」 */
export async function createKnowledgeBase(body: { name: string; description: string; visibility: "private" | "public"; purpose?: Purpose | null }) {
  return unwrap(await api.POST("/knowledge-bases", { body }));
}

/** 改知识库的名字 / 描述 / 谁能看见 */
export async function updateKnowledgeBase(kbId: string, body: { name: string; description: string; visibility: "private" | "public"; purpose?: Purpose | null }) {
  return unwrap(await api.PATCH("/knowledge-bases/{kb_id}", { params: { path: { kb_id: kbId } }, body }));
}

/** 删除知识库: 里面的文档、问答历史、学习记录一起删 (后端 services/knowledge_bases.delete) */
export async function deleteKnowledgeBase(kbId: string) {
  unwrapEmpty(await api.DELETE("/knowledge-bases/{kb_id}", { params: { path: { kb_id: kbId } } }));
}

export async function listDocuments(kbId: string) {
  return unwrap(await api.GET("/knowledge-bases/{kb_id}/documents", { params: { path: { kb_id: kbId } } }));
}

/** 一份文档的元数据 (状态, 类型, 大小, 字数, 上传时间): 文档详情的头部 */
export async function getDocument(docId: string) {
  return unwrap(await api.GET("/documents/{doc_id}", { params: { path: { doc_id: docId } } }));
}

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

/** 文档的规范文本 (索引用的那份): 出处的字符区间就是在它上面算的, 看原文时照它高亮 */
export async function getDocumentContent(docId: string) {
  return unwrap(await api.GET("/documents/{doc_id}/content", { params: { path: { doc_id: docId } } }));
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

/** 从网页导入: 后端去抓这个网址 (守网站的规则), 之后和普通上传一样在后台处理. 同一个网页 (内容也一样) 导入过就返回原来那份 */
export async function importWebPage(kbId: string, url: string) {
  return unwrap(await api.POST("/knowledge-bases/{kb_id}/documents/web", { params: { path: { kb_id: kbId } }, body: { url } }));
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

/** 提问框下面的建议问题 (从文档里出的, 后端检索验证过); 取不到就用通用的几句 */
export async function listSuggestions(kbId: string) {
  return unwrap(await api.GET("/knowledge-bases/{kb_id}/suggestions", { params: { path: { kb_id: kbId } } }));
}

/** 删除一份文档 (后端先软删除, 派生数据随后清理); 成功没有内容 */
export async function deleteDocument(docId: string) {
  unwrapEmpty(await api.DELETE("/documents/{doc_id}", { params: { path: { doc_id: docId } } }));
}

/** 处理失败的文档重新排队处理 */
export async function retryDocument(docId: string) {
  return unwrap(await api.POST("/documents/{doc_id}/retry", { params: { path: { doc_id: docId } } }));
}

/** 一节的详情 (章节详情抽屉): 状态 + 这个人在这一节答过的题 */
export async function getLearnSection(kbId: string, sectionId: string) {
  return unwrap(await api.GET("/knowledge-bases/{kb_id}/learn/sections/{section_id}", { params: { path: { kb_id: kbId, section_id: sectionId } } }));
}

/** 学习设置: 题型 + 每轮几道题 + 追不追问. 每个人一份, 所有知识库通用 (「我的」→ Preferences; 网页设置页是同一份) */
export async function getLearnSettings() {
  return unwrap(await api.GET("/me/learn-settings"));
}

/** 改学习设置 (只改传了的), 从下一轮开始生效 */
export async function saveLearnSettings(body: { preference?: "auto" | "quick" | "explain" | "cards"; round_length?: 5 | 10 | 15 | 20; follow_up?: boolean }) {
  return unwrap(await api.PUT("/me/learn-settings", { body }));
}

// - 关于你: 身份 + 主要用途 (后端 learner_profile 模块). 注册后第一次进来问一次, 偏好页里随时改 (app/about-you.tsx) -

export async function getLearnerProfile() {
  return unwrap(await api.GET("/me/learner-profile"));
}

/** 整份替换; 全空 = 跳过 (以后不再问) */
export async function saveLearnerProfile(body: LearnerProfileUpdate) {
  return unwrap(await api.PUT("/me/learner-profile", { body }));
}

// - 记忆: Folio 记得的事 (目标、学习习惯、总是出错的地方; 后端 memory 模块). 「我的」→ Preferences → 记忆 (app/memory.tsx) -

export async function listMemories() {
  return unwrap(await api.GET("/me/memories"));
}

export async function getMemorySettings() {
  return unwrap(await api.GET("/me/memory-settings"));
}

/** 总开关: 关了不再记、也不再用; 已有的保留 */
export async function setMemoryEnabled(enabled: boolean) {
  return unwrap(await api.PUT("/me/memory-settings", { body: { enabled } }));
}

export async function editMemory(id: string, text: string) {
  unwrapEmpty(await api.PATCH("/me/memories/{memory_id}", { params: { path: { memory_id: id } }, body: { text } }));
}

export async function forgetMemory(id: string) {
  unwrapEmpty(await api.DELETE("/me/memories/{memory_id}", { params: { path: { memory_id: id } } }));
}

export async function forgetAllMemories() {
  unwrapEmpty(await api.DELETE("/me/memories"));
}

/** 马上整理一次 (平时后台隔一段时间自动整理), 返回整理后的全部记忆 */
export async function consolidateMemories() {
  return unwrap(await api.POST("/me/memories/consolidate"));
}

/** 问答历史, 最新的在前, 一次一页. before: 上一页最后 (最早) 那条的 id, 取比它更早的 */
export async function listAskHistory(kbId: string, before?: string) {
  return unwrap(await api.GET("/knowledge-bases/{kb_id}/history", { params: { path: { kb_id: kbId }, query: { before, limit: 20 } } }));
}

/** 模型设置: 「我的」里显示免费回答还剩几次, 改回答语言 */
export async function getLlmSettings() {
  return unwrap(await api.GET("/me/llm-settings"));
}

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
  return withRenewal(send, responseExpired);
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

/** 知识点图谱 (能读这个知识库就能看; 还没生成时 status = "none") */
export async function getGraph(kbId: string) {
  return unwrap(await api.GET("/knowledge-bases/{kb_id}/graph", { params: { path: { kb_id: kbId } } }));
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

/** 注销账号: 后端删掉这个用户的全部数据; 之后本机的令牌也清掉 (刷新令牌在后端已经没了, 不用再调退出接口) */
export async function deleteAccount() {
  unwrapEmpty(await api.DELETE("/me"));
  await tokens.clear();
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

/** 一打开就问 (不用登录): 最低版本, 哪些功能开着 (src/features/app-config) */
export async function getAppConfig() {
  return unwrap(await open.GET("/app/config"));
}
