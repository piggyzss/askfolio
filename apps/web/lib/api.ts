/**
 * 后端 API 客户端。
 *
 * 这个文件只在**服务端**运行（Server Components 和 Server Actions 里调用）。
 * 所以它可以安全地读 process.env.ATLAS_API_URL 这种不带 NEXT_PUBLIC_ 前缀的变量，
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
 * 这个文件现在只剩三件事：认证头、把错误变成 ApiError、给页面一组好用的函数名。
 */

import createClient from "openapi-fetch";
import type { components, paths } from "./api-types";

const API_URL = process.env.ATLAS_API_URL ?? "http://localhost:8000";

// 认证的替身。D1 不做登录，固定一个 demo 用户。
const DEMO_USER_ID = "demo-user";

// 服务间密钥（Day 3）。线上 FastAPI 只接受带这个头的请求，见 services/api/app/deps.py。
// 和 ATLAS_API_URL 一样没有 NEXT_PUBLIC_ 前缀：它只存在于 Next.js 服务端，浏览器永远拿不到。
// 本地不设，后端也不检查。
const INTERNAL_API_KEY = process.env.ATLAS_INTERNAL_API_KEY;

const client = createClient<paths>({
  baseUrl: API_URL,
  headers: {
    "X-User-Id": DEMO_USER_ID,
    ...(INTERNAL_API_KEY ? { "X-Internal-Key": INTERNAL_API_KEY } : {}),
  },
});

// 对外的类型直接取自生成的 schema，页面代码不需要知道 api-types.ts 的存在
export type KnowledgeBase = components["schemas"]["KnowledgeBase"];
export type Document = components["schemas"]["Document"];
export type DocumentStatus = Document["status"];

/**
 * 带状态码的错误。调用方需要区分「404 → notFound()」「415 → 告诉用户换文件」
 * 和「500 → 真出事了」，光一个 message 字符串做不到。
 */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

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
  if (error !== undefined || data === undefined) {
    // FastAPI 的错误体是 {"detail": "..."}；422 时 detail 是一个数组
    const detail = (error as { detail?: unknown } | undefined)?.detail;
    const message = typeof detail === "string" ? detail : JSON.stringify(detail ?? error);
    throw new ApiError(response.status, `${action} failed (${response.status}): ${message}`);
  }
  return data;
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

/** 创建知识库。被 Server Action 调用。 */
export async function createKnowledgeBase(name: string, description: string) {
  return unwrap(await client.POST("/knowledge-bases", { body: { name, description } }), "Creating knowledge base");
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
