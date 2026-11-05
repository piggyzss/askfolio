/**
 * 后端 API 客户端。
 *
 * 这个文件只在**服务端**运行（Server Components 和 Server Actions 里调用）。
 * 所以它可以安全地读 process.env.ASKFOLIO_API_URL 这种不带 NEXT_PUBLIC_ 前缀的变量，
 * 以后换成真鉴权时也可以在这里读 httpOnly cookie —— 浏览器永远看不到这些。
 *
 * Day 2 起，类型不再手写，而是从后端的 OpenAPI 规范生成：
 *
 *   FastAPI 的 Pydantic 模型 + 路由
 *     → pnpm gen:api（services/api/scripts/export_openapi.py 导出 lib/openapi.json）
 *     → openapi-typescript 生成 lib/api-types.ts（不要手改）
 *     → 本文件用 openapi-fetch 发请求，URL、参数、请求体、响应体全部有类型检查
 *
 * 契约只有一份来源：后端改了字段名，重新 gen:api 后这里会**编译失败**，
 * 而不是等到运行时在页面上炸出 undefined。
 * （手写版本时期就已经漂移了一次：手写的 Document 类型漏掉了 owner_id。）
 *
 * 这个文件现在只剩三件事：认证头（从登录会话取用户 id）、把错误变成 ApiError、给页面一组好用的函数名。
 */

import createClient from "openapi-fetch";
import { getUserId } from "@/lib/auth/session";
import type { components, paths } from "./api-types";
import { ApiError, ErrorCode, toErrorBody } from "./errors";

const API_URL = process.env.ASKFOLIO_API_URL ?? "http://localhost:8000";

// 服务间密钥（Day 3）。线上 FastAPI 只接受带这个头的请求，见 services/api/app/deps.py。
// 和 ASKFOLIO_API_URL 一样没有 NEXT_PUBLIC_ 前缀：它只存在于 Next.js 服务端，浏览器永远拿不到。
// 本地不设，后端也不检查。
const INTERNAL_API_KEY = process.env.ASKFOLIO_INTERNAL_API_KEY;

const client = createClient<paths>({
  baseUrl: API_URL,
  headers: INTERNAL_API_KEY ? { "X-Internal-Key": INTERNAL_API_KEY } : {},
});

/**
 * 每个请求发出前，从登录会话里取当前用户 id，放进 X-User-Id。
 *
 * 以前这里是写死的 demo-user（认证的替身）。FastAPI 那边完全没改：它照旧按 X-User-Id 隔离数据，
 * 只是这个值现在是真实登录用户的 id（"github:12345" 这种）。
 *
 * 没有会话就直接抛 401，**不发请求** —— 宁可报错，也不能带着空的或别人的 id 去后端。
 * middleware 已经挡掉了未登录的请求，这里是第二道防线。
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

// 对外的类型直接取自生成的 schema，页面代码不需要知道 api-types.ts 的存在
export type KnowledgeBase = components["schemas"]["KnowledgeBase"];
export type Document = components["schemas"]["Document"];
export type DocumentStatus = Document["status"];
export type Visibility = KnowledgeBase["visibility"];
type KnowledgeBaseInput = components["schemas"]["KnowledgeBaseCreate"];
type KnowledgeBasePatch = components["schemas"]["KnowledgeBaseUpdate"];

/**
 * openapi-fetch 不抛异常，而是返回 { data, error, response }：
 * 4xx/5xx 时 error 有值、data 是 undefined。
 *
 * 这和原生 fetch 是同一个道理 —— HTTP 500 不会 reject，只有网络层失败才抛 ——
 * 区别是现在类型系统会逼你处理 error：不检查就拿 data，类型是 `T | undefined`，编译不过。
 * 这里统一检查一次，把它变成 ApiError 抛出，调用方拿到的就是确定的 T。
 */
function unwrap<T>(
  result: { data?: T; error?: unknown; response: Response },
  action: string,
): T {
  const { data, error, response } = result;
  if (error !== undefined || data === undefined) throw toApiError(error, response, action);
  return data;
}

/** 没有响应体的接口（204 No Content）：只检查成功与否。 */
function unwrapEmpty(result: { error?: unknown; response: Response }, action: string): void {
  if (!result.response.ok) throw toApiError(result.error, result.response, action);
}

/** message 前面加上是哪个操作，只为了日志好读；给用户看的文案由 errors.ts 按 code 决定。 */
function toApiError(error: unknown, response: Response, action: string): ApiError {
  const body = toErrorBody(error, response.status);
  return new ApiError(response.status, { ...body, message: `${action} failed: ${body.message}` });
}

/**
 * 拉取当前用户的知识库列表。
 *
 * cache: "no-store" 表示每次请求都真去后端取。Next.js 15 的 fetch 默认就不缓存，
 * 但显式写出来更清楚。D9 讲缓存层次时会回来改这里，看不同策略下页面行为怎么变。
 */
export async function listKnowledgeBases() {
  return unwrap(await client.GET("/knowledge-bases", { cache: "no-store" }), "Loading knowledge bases");
}

/** 别人公开的知识库（首页「公开知识库」列表）。 */
export async function listPublicKnowledgeBases() {
  return unwrap(await client.GET("/knowledge-bases/public", { cache: "no-store" }), "Loading public knowledge bases");
}

/** 创建知识库。被 Server Action 调用。 */
export async function createKnowledgeBase(input: KnowledgeBaseInput) {
  return unwrap(await client.POST("/knowledge-bases", { body: input }), "Creating knowledge base");
}

/** 修改名称 / 描述 / 可见性。只传要改的字段。 */
export async function updateKnowledgeBase(id: string, patch: KnowledgeBasePatch) {
  return unwrap(
    await client.PATCH("/knowledge-bases/{kb_id}", { params: { path: { kb_id: id } }, body: patch }),
    "Updating knowledge base",
  );
}

/** 删除（软删除）。 */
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
 * 上传文档。返回 created=false 表示同一文件已上传过（后端返回 200 而不是 201）。
 *
 * 生成器在这里有一个已知的不完美：OpenAPI 用 `type: string, format: binary` 描述文件，
 * openapi-typescript 把它映射成 TS 的 string，而我们手里是 File。所以 body 处要做一次断言，
 * 再用 bodySerializer 把它装进 FormData。
 *
 * 传 FormData 时不能手写 Content-Type —— multipart 需要 boundary=...，
 * 只有 fetch 自己生成才带得上（openapi-fetch 看到 FormData 会自动去掉默认的 JSON 头）。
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
 * 流式问答（Day 4）。返回 FastAPI 的 SSE 响应体，原样交给 route handler 转发给浏览器。
 *
 * parseAs: "stream"：openapi-fetch 不去解析响应体，直接把 ReadableStream 交给我们 ——
 * 默认它会 await response.json()，那样就得等整个回答生成完，流式就没了。
 * URL、路径参数、请求体照样有类型检查。
 *
 * signal：浏览器断开（关页面、点 Stop）时，route handler 会把这个信号 abort，
 * fetch 随之断开和 FastAPI 的连接 → FastAPI 取消生成器 → 关掉和 Anthropic 的连接。
 * 少了这一环，用户走了，模型还在后台一直生成、一直计费。
 *
 * 错误（404/422/502/503）是在流开始之前返回的普通 JSON，unwrap 照常处理。
 */
export async function askStream(kbId: string, question: string, signal: AbortSignal) {
  return unwrap(
    await client.POST("/knowledge-bases/{kb_id}/ask", {
      params: { path: { kb_id: kbId } },
      body: { question },
      parseAs: "stream",
      signal,
    }),
    "Ask",
  );
}

/** 单个文档的元数据（查看页的标题、状态）。 */
export async function getDocument(docId: string) {
  return unwrap(
    await client.GET("/documents/{doc_id}", { params: { path: { doc_id: docId } }, cache: "no-store" }),
    "Loading document",
  );
}

/** 文档的文本内容（查看页）。超过 20 万字符只返回前面部分，truncated=true。 */
export async function getDocumentContent(docId: string) {
  return unwrap(
    await client.GET("/documents/{doc_id}/content", { params: { path: { doc_id: docId } }, cache: "no-store" }),
    "Loading document content",
  );
}
