/**
 * 后端 API 客户端.
 *
 * 这个文件只在**服务端**运行 (Server Components 和 Server Actions 里调用).
 * 所以它可以安全地读 process.env.ASKFOLIO_API_URL 这种不带 NEXT_PUBLIC_ 前缀的变量,
 * 以后换成真鉴权时也可以在这里读 httpOnly cookie - 浏览器永远看不到这些.
 *
 * Day 2 起, 类型不再手写, 而是从后端的 OpenAPI 规范生成:
 *
 *   FastAPI 的 Pydantic 模型 + 路由
 *     → pnpm gen:api (services/api/scripts/export_openapi.py 导出 lib/openapi.json)
 *     → openapi-typescript 生成 lib/api-types.ts (不要手改)
 *     → 本文件用 openapi-fetch 发请求, URL, 参数, 请求体, 响应体全部有类型检查
 *
 * 契约只有一份来源: 后端改了字段名, 重新 gen:api 后这里会**编译失败**,
 * 而不是等到运行时在页面上炸出 undefined.
 * (手写版本时期就已经漂移了一次: 手写的 Document 类型漏掉了 owner_id.)
 *
 * 这个文件现在只剩三件事: 认证头 (从登录会话取用户 id), 把错误变成 ApiError, 给页面一组好用的函数名.
 */

// 客户端组件不小心 (值) 导入这个文件时, 构建直接报错, 而不是把密钥打包进浏览器的 JS. 只导入类型 (import type) 没关系
import "server-only";
import createClient from "openapi-fetch";
import { getUserId } from "@/lib/auth/session";
import type { components, LearnAnswer, LearnRoundCreate, paths } from "@askfolio/core/api";
import { ApiError, ErrorCode, toErrorBody } from "@askfolio/core/api";

const API_URL = process.env.ASKFOLIO_API_URL ?? "http://localhost:8000";

// 服务间密钥 (Day 3). 线上 FastAPI 只接受带这个头的请求, 见 services/api/app/deps.py.
// 和 ASKFOLIO_API_URL 一样没有 NEXT_PUBLIC_ 前缀: 它只存在于 Next.js 服务端, 浏览器永远拿不到.
// 本地不设, 后端也不检查.
const INTERNAL_API_KEY = process.env.ASKFOLIO_INTERNAL_API_KEY;

const client = createClient<paths>({
  baseUrl: API_URL,
  headers: INTERNAL_API_KEY ? { "X-Internal-Key": INTERNAL_API_KEY } : {},
});

/**
 * 每个请求发出前, 从登录会话里取当前用户 id, 放进 X-User-Id.
 *
 * 以前这里是写死的 demo-user (认证的替身). FastAPI 那边完全没改: 它照旧按 X-User-Id 隔离数据,
 * 只是这个值现在是真实登录用户的 id ("github:12345" 这种).
 *
 * 没有会话就直接抛 401, **不发请求** - 宁可报错, 也不能带着空的或别人的 id 去后端.
 * middleware 已经挡掉了未登录的请求, 这里是第二道防线.
 */
client.use({
  async onRequest({ request }) {
    const userId = await getUserId();
    if (!userId) {
      throw ApiError.of(ErrorCode.UNAUTHORIZED, "no session");
    }
    request.headers.set("X-User-Id", userId);
    return request;
  },
});

// 对外的类型在共享包里 (手机 App 也用): 页面代码照旧从这里 import, 不需要知道共享包的存在
export type {
  AnswerPreferences,
  AnswerSource,
  AskHistoryItem,
  Document,
  DocumentStatus,
  GenerationSettings,
  KnowledgeBase,
  LearnAnswer,
  LearnFeedback,
  LearnFollowUp,
  LearnOverview,
  LearnQuestion,
  LearnReport,
  LearnRound,
  LearnRoundCreate,
  LearnSectionDetail,
  LearnSource,
  LlmSettings,
  ProfileSettings,
  UsageSummary,
  Visibility,
} from "@askfolio/core/api";
type LlmCredentialInput = components["schemas"]["LlmCredentialSave"];
type KnowledgeBaseInput = components["schemas"]["KnowledgeBaseCreate"];
type KnowledgeBasePatch = components["schemas"]["KnowledgeBaseUpdate"];

/**
 * openapi-fetch 不抛异常, 而是返回 { data, error, response }:
 * 4xx/5xx 时 error 有值, data 是 undefined.
 *
 * 这和原生 fetch 是同一个道理 - HTTP 500 不会 reject, 只有网络层失败才抛 -
 * 区别是现在类型系统会逼你处理 error: 不检查就拿 data, 类型是 `T | undefined`, 编译不过.
 * 这里统一检查一次, 把它变成 ApiError 抛出.
 *
 * 成功响应都包在外壳里 ({code: 0, message: "ok", data}, 见后端 models.py 的 Resp):
 * 外壳只在这里拆掉, 页面和组件拿到的直接是资源本身 (T), 不知道外壳的存在.
 */
function unwrap<T>(result: { data?: { data: T }; error?: unknown; response: Response }, action: string): T {
  return checked(result, action).data;
}

/** 只检查成功与否, 不拆外壳: 流式问答的响应体是 SSE 流, 不是 JSON 外壳. */
function checked<T>(result: { data?: T; error?: unknown; response: Response }, action: string): T {
  const { data, error, response } = result;
  if (error !== undefined || data === undefined) throw toApiError(error, response, action);
  return data;
}

/** 没有响应体的接口 (204 No Content): 只检查成功与否. */
function unwrapEmpty(result: { error?: unknown; response: Response }, action: string): void {
  if (!result.response.ok) throw toApiError(result.error, result.response, action);
}

/** message 前面加上是哪个操作, 只为了日志好读; 给用户看的文案由 errors.ts 按 code 决定. */
function toApiError(error: unknown, response: Response, action: string): ApiError {
  const body = toErrorBody(error, response.status);
  return new ApiError(response.status, { ...body, message: `${action} failed: ${body.message}` });
}

/**
 * 拉取当前用户的知识库列表.
 *
 * cache: "no-store" 表示每次请求都真去后端取. Next.js 15 的 fetch 默认就不缓存,
 * 但显式写出来更清楚. D9 讲缓存层次时会回来改这里, 看不同策略下页面行为怎么变.
 */
export async function listKnowledgeBases() {
  return unwrap(await client.GET("/knowledge-bases", { cache: "no-store" }), "Loading knowledge bases");
}

/** 别人公开的知识库 (首页 "公开知识库" 列表). */
export async function listPublicKnowledgeBases() {
  return unwrap(await client.GET("/knowledge-bases/public", { cache: "no-store" }), "Loading public knowledge bases");
}

/** 创建知识库. 被 Server Action 调用. */
export async function createKnowledgeBase(input: KnowledgeBaseInput) {
  return unwrap(await client.POST("/knowledge-bases", { body: input }), "Creating knowledge base");
}

/** 修改名称 / 描述 / 可见性. 只传要改的字段. */
export async function updateKnowledgeBase(id: string, patch: KnowledgeBasePatch) {
  return unwrap(
    await client.PATCH("/knowledge-bases/{kb_id}", { params: { path: { kb_id: id } }, body: patch }),
    "Updating knowledge base",
  );
}

/** 删除 (软删除). */
export async function deleteKnowledgeBase(id: string) {
  unwrapEmpty(await client.DELETE("/knowledge-bases/{kb_id}", { params: { path: { kb_id: id } } }), "Deleting knowledge base");
}

export async function deleteDocument(docId: string) {
  unwrapEmpty(await client.DELETE("/documents/{doc_id}", { params: { path: { doc_id: docId } } }), "Deleting document");
}

export async function getKnowledgeBase(id: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}", {
      params: { path: { kb_id: id } },
      cache: "no-store",
    }),
    "Loading knowledge base",
  );
}

export async function listDocuments(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/documents", {
      params: { path: { kb_id: kbId } },
      cache: "no-store",
    }),
    "Loading documents",
  );
}

/**
 * 上传文档. 返回 created=false 表示同一文件已上传过 (后端返回 200 而不是 201).
 *
 * 生成器在这里有一个已知的不完美: OpenAPI 用 `type: string, format: binary` 描述文件,
 * openapi-typescript 把它映射成 TS 的 string, 而我们手里是 File. 所以 body 处要做一次断言,
 * 再用 bodySerializer 把它装进 FormData.
 *
 * 传 FormData 时不能手写 Content-Type - multipart 需要 boundary=...,
 * 只有 fetch 自己生成才带得上 (openapi-fetch 看到 FormData 会自动去掉默认的 JSON 头).
 */
export async function uploadDocument(kbId: string, file: File) {
  const result = await client.POST("/knowledge-bases/{kb_id}/documents", {
    params: { path: { kb_id: kbId } },
    body: { file: file as unknown as string },
    bodySerializer: () => {
      const form = new FormData();
      form.append("file", file, file.name);
      return form;
    },
  });
  const document = unwrap(result, "Upload");
  return { document, created: result.response.status === 201 };
}

export async function retryDocument(docId: string) {
  return unwrap(
    await client.POST("/documents/{doc_id}/retry", { params: { path: { doc_id: docId } } }),
    "Retry",
  );
}

/**
 * 流式问答 (Day 4). 返回 FastAPI 的 SSE 响应体, 原样交给 route handler 转发给浏览器.
 *
 * parseAs: "stream": openapi-fetch 不去解析响应体, 直接把 ReadableStream 交给我们 -
 * 默认它会 await response.json(), 那样就得等整个回答生成完, 流式就没了.
 * URL, 路径参数, 请求体照样有类型检查.
 *
 * signal: 浏览器断开 (关页面, 点 Stop) 时, route handler 会把这个信号 abort,
 * fetch 随之断开和 FastAPI 的连接 → FastAPI 取消生成器 → 关掉和 Anthropic 的连接.
 * 少了这一环, 用户走了, 模型还在后台一直生成, 一直计费.
 *
 * 错误 (404/422/502/503) 是在流开始之前返回的普通 JSON, unwrap 照常处理.
 */
export async function askStream(kbId: string, question: string, signal: AbortSignal) {
  return checked(
    await client.POST("/knowledge-bases/{kb_id}/ask", {
      params: { path: { kb_id: kbId } },
      body: { question },
      parseAs: "stream",
      signal,
    }),
    "Ask",
  );
}

/**
 * 问答历史, 最新的在前, 每次一页 (只有主人能看).
 * before: 上一页最早那条的 id, 取比它更早的; total 是全部条数, 用来判断上面还有没有.
 */
export async function listAskHistory(kbId: string, before?: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/history", {
      params: { path: { kb_id: kbId }, query: { before } },
      cache: "no-store",
    }),
    "Loading history",
  );
}

/** 一个文档 (独立的文档查看页用; 知识库页从列表里直接找, 不单独请求). */
export async function getDocument(docId: string) {
  return unwrap(
    await client.GET("/documents/{doc_id}", { params: { path: { doc_id: docId } }, cache: "no-store" }),
    "Loading document",
  );
}

/** 文档的文本内容 (文档抽屉). 超过 20 万字符只返回前面部分, truncated=true. */
export async function getDocumentContent(docId: string) {
  return unwrap(
    await client.GET("/documents/{doc_id}/content", { params: { path: { doc_id: docId } }, cache: "no-store" }),
    "Loading document content",
  );
}

/**
 * 原始文件 (PDF 查看器用): 返回后端的响应, 由 Route Handler 原样转给浏览器 (不读进内存).
 * 失败时抛 ApiError (没权限 / 不存在都是 404).
 */
export async function getDocumentFile(docId: string, signal: AbortSignal) {
  const result = await client.GET("/documents/{doc_id}/file", {
    params: { path: { doc_id: docId } },
    parseAs: "stream",
    cache: "no-store",
    signal,
  });
  checked(result, "Loading document file");
  return result.response;
}

/** 当前用户的模型设置: 可选的服务商, 存着的 key (只有后 4 位), 今天的免费额度. */
export async function getLlmSettings() {
  return unwrap(await client.GET("/me/llm-settings", { cache: "no-store" }), "Loading settings");
}

/** 保存自己的 key / 模型. 后端会先用它请求一次, 通过了才存. api_key 不传 = 沿用已存的. */
export async function saveLlmCredential(input: LlmCredentialInput) {
  return unwrap(await client.PUT("/me/llm-settings/credential", { body: input }), "Saving API key");
}

export async function deleteLlmCredential() {
  return unwrap(await client.DELETE("/me/llm-settings/credential"), "Removing API key");
}

/** 改设置里的几项: 先用谁的 key, 回答偏好, 模型参数. 只改传了的那几项 */
export async function updateLlmPreference(patch: components["schemas"]["LlmPreferenceUpdate"]) {
  return unwrap(await client.PATCH("/me/llm-settings", { body: patch }), "Updating settings");
}

/** 这个月的用量 (回答次数, token), 按免费回答 / 自己的 key 分开 */
export async function getUsage() {
  return unwrap(await client.GET("/me/usage", { cache: "no-store" }), "Loading usage");
}

// - 学习 (Learn 标签): 后端的 app/routers/learn.py -

/** 总览: 文档 → 节 (带当前用户的掌握程度), 没做完的一轮. */
export async function getLearnOverview(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/learn", { params: { path: { kb_id: kbId } }, cache: "no-store" }),
    "Loading learn overview",
  );
}

/** 一节: 整节原文 + 当前用户在这一节答过的题. */
export async function getLearnSection(kbId: string, sectionId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/learn/sections/{section_id}", {
      params: { path: { kb_id: kbId, section_id: sectionId } },
      cache: "no-store",
    }),
    "Loading section",
  );
}

/** 开一轮: 后端出好 10 道题 (调模型, 要等几秒), 返回第 1 题. */
export async function startLearnRound(kbId: string, input: LearnRoundCreate) {
  return unwrap(
    await client.POST("/knowledge-bases/{kb_id}/learn/rounds", { params: { path: { kb_id: kbId } }, body: input }),
    "Starting a round",
  );
}

/** 语音作答说完后: 对照题目和原文改掉听错的字 (中英混说时英文术语常被听成汉字) */
export async function fixDictation(roundId: string, text: string) {
  return unwrap(
    await client.POST("/learn/rounds/{round_id}/dictation", { params: { path: { round_id: roundId } }, body: { text } }),
    "Fixing a dictated answer",
  );
}

/** 最近一份学习报告; 还没生成过是 null */
export async function getLatestReport(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/learn/reports/latest", { params: { path: { kb_id: kbId } }, cache: "no-store" }),
    "Loading study report",
  );
}

/** 生成一份学习报告 (数字后端算, 点评用界面语言写) */
export async function generateReport(kbId: string, locale: "en" | "zh") {
  return unwrap(
    await client.POST("/knowledge-bases/{kb_id}/learn/reports", { params: { path: { kb_id: kbId } }, body: { locale } }),
    "Generating study report",
  );
}

/** 交一道题 (或者它的追问): 返回批改 + 下一题 / 追问 / 收获. */
export async function answerLearnRound(roundId: string, input: LearnAnswer) {
  return unwrap(
    await client.POST("/learn/rounds/{round_id}/answer", { params: { path: { round_id: roundId } }, body: input }),
    "Answering",
  );
}

/** 一轮现在的状态 (Continue, 刷新页面). 不推进. */
export async function getLearnRound(roundId: string) {
  return unwrap(
    await client.GET("/learn/rounds/{round_id}", { params: { path: { round_id: roundId } }, cache: "no-store" }),
    "Loading round",
  );
}

/** 这个知识库的题型设置 (每个人各一份), 从下一轮开始生效. */
export async function saveLearnPreference(kbId: string, preference: components["schemas"]["LearnPreference"]["preference"]) {
  return unwrap(
    await client.PUT("/knowledge-bases/{kb_id}/learn/preference", { params: { path: { kb_id: kbId } }, body: { preference } }),
    "Saving question type",
  );
}

/** Ask 的建议问题: 从这个知识库的文档里出, 检索验证过; 各文档轮流, 新的文档在前. */
export async function listSuggestions(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/suggestions", { params: { path: { kb_id: kbId } }, cache: "no-store" }),
    "Loading suggestions",
  );
}

/**
 * 手机 App 的 GitHub / Google 登录: 当前 (已登录的) 用户替 App 要一个一次性登录码,
 * 和 App 发起时给的 code_challenge 绑在一起. 流程见 app/mobile/ 和 services/api/app/services/sessions.py
 */
export async function createAppSignInCode(codeChallenge: string) {
  return unwrap(await client.POST("/auth/app-codes", { body: { code_challenge: codeChallenge } }), "Signing in to the app");
}

// - 个人资料 (设置页「个人资料」): 昵称和头像 -


export async function getProfile() {
  return unwrap(await client.GET("/me/profile", { cache: "no-store" }), "Loading profile");
}

export async function setNickname(nickname: string | null) {
  return unwrap(await client.PUT("/me/profile/nickname", { body: { nickname } }), "Saving nickname");
}

export async function uploadAvatar(file: Blob) {
  return unwrap(
    await client.PUT("/me/profile/avatar", {
      body: { file: file as unknown as string },
      bodySerializer: () => {
        const form = new FormData();
        form.append("file", file, "avatar");
        return form;
      },
    }),
    "Uploading avatar",
  );
}

export async function resetAvatar() {
  return unwrap(await client.DELETE("/me/profile/avatar"), "Resetting avatar");
}

/** 自己上传的头像图片 (原样的响应, 交给 /api/me/avatar 转给浏览器) */
export async function getAvatarImage(signal: AbortSignal) {
  const result = await client.GET("/me/profile/avatar", { parseAs: "stream", cache: "no-store", signal });
  checked(result, "Loading avatar");
  return result.response;
}
