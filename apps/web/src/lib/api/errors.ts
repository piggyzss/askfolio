/**
 * 后端错误在前端的唯一入口: 解析错误响应, 决定给用户看什么.
 *
 * 后端所有失败响应都是同一个形状 {code, message, data: null, retryable, details}
 * (和成功响应同一个外壳, 见后端 models.py; 流式问答中途出错时, error 事件的 data 是去掉 data 字段的同一个形状).
 * 分工是:
 *   code      判断发生了什么 - 只看它, 不看 HTTP 状态码 (同一个 503 可能是 "没配置" 也可能是 "暂时忙")
 *   message   写给开发者的英文, 进日志, 不展示给用户
 *   details   拼文案用的参数 (文件大小上限, 允许的类型...)
 *
 * 给用户看的文案在这里按错误码维护, 而不是由后端返回: 同一个错误在不同页面可以说不同的话,
 * 以后做多语言也只改这一处. MESSAGES 的类型是 Record<ErrorCode, ...> -
 * 后端新增一个错误码, 跑完 pnpm gen:api, 这里缺了对应文案就会编译失败.
 *
 * 这个文件浏览器和服务端都会用到, 所以不能 import 只能在服务端跑的东西 (比如 lib/api.ts).
 */

import type { components } from "./api-types";
import { ErrorCode } from "./error-codes";
import { formatBytes } from "@/lib/format";

export { ErrorCode };
// 一个错误: 失败响应去掉 data (总是 null) 的部分. SSE 的 error 事件也是这个形状
export type ErrorBody = Omit<components["schemas"]["ErrorResponse"], "data">;
type Details = NonNullable<ErrorBody["details"]>;

/** 带错误码的错误. 调用方按 code 区分 "告诉用户换个文件" 和 "真出事了". */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly retryable: boolean;
  readonly details: Details;

  constructor(status: number, body: ErrorBody) {
    super(body.message);
    this.status = status;
    this.code = body.code;
    this.retryable = body.retryable;
    this.details = body.details ?? {};
  }

  /** 前端自己产生的错误 (没登录, 参数为空). HTTP 状态码取错误码的前三位, 和后端 ErrorCode.http_status 同一规则. */
  static of(code: ErrorCode, message: string): ApiError {
    return new ApiError(Math.floor(code / 10000), { code, message, retryable: false, details: {} });
  }

  /** 还原成响应体里的 error 对象: route handler 把错误原样转给浏览器时用. */
  get body(): ErrorBody {
    return { code: this.code, message: this.message, retryable: this.retryable, details: this.details };
  }
}

/** 是不是某几种错误码之一的 ApiError. 不传错误码 = 任何 ApiError. */
export function isApiError(e: unknown, ...codes: ErrorCode[]): e is ApiError {
  return e instanceof ApiError && (codes.length === 0 || codes.includes(e.code));
}

/**
 * 从响应体里取出 ErrorBody.
 * 不是我们的格式时 (Vercel / 代理返回的 HTML 错误页, 网关超时) 按 INTERNAL_ERROR 处理, 调用方不用再判断.
 */
export function toErrorBody(json: unknown, status: number): ErrorBody {
  const error = json as Partial<ErrorBody> | null | undefined;
  if (typeof error?.code === "number" && typeof error.message === "string") {
    return { code: error.code, message: error.message, retryable: error.retryable ?? false, details: error.details ?? {} };
  }
  return {
    code: ErrorCode.INTERNAL_ERROR,
    message: `unexpected error response (HTTP ${status})`,
    retryable: status >= 500,
    details: {},
  };
}

/** 给用户看的一句话. */
export function errorMessage(error: Pick<ErrorBody, "code" | "details">): string {
  // 后端比前端先部署, 带来了一个前端还不认识的错误码时, MESSAGES 里会查不到
  return MESSAGES[error.code]?.(error.details ?? {}) ?? MESSAGES[ErrorCode.INTERNAL_ERROR]({});
}

const IS_DEV = process.env.NODE_ENV === "development";

const MESSAGES: Record<ErrorCode, (details: Details) => string> = {
  [ErrorCode.INTERNAL_ERROR]: () => "Something went wrong on our side. Try again.",
  [ErrorCode.VALIDATION_FAILED]: () => "Some of the input isn't valid. Check it and try again.",
  [ErrorCode.UNAUTHORIZED]: () => "Your session has ended. Sign in again.",
  [ErrorCode.ROUTE_NOT_FOUND]: () => "This action isn't available.",
  [ErrorCode.METHOD_NOT_ALLOWED]: () => "This action isn't available.",

  [ErrorCode.KB_NOT_FOUND]: () => "This knowledge base no longer exists.",
  // 提问框按页面上的文档状态自己解释原因 (ask-panel 的 BLOCKERS), 这两条只是兜底
  [ErrorCode.KB_HAS_NO_DOCUMENTS]: () => "Upload a document first, then ask about it.",
  [ErrorCode.KB_NOT_READY]: () => "None of your documents are ready yet.",

  [ErrorCode.DOCUMENT_NOT_FOUND]: () => "This document no longer exists.",
  [ErrorCode.UNSUPPORTED_FILE_TYPE]: (d) =>
    Array.isArray(d.allowed) ? `Only ${d.allowed.join(", ")} files are supported.` : "This file type isn't supported.",
  [ErrorCode.FILE_TOO_LARGE]: (d) =>
    typeof d.max_bytes === "number" ? `Files can be up to ${formatBytes(d.max_bytes)}.` : "This file is too large.",
  [ErrorCode.DOCUMENT_NOT_RETRYABLE]: () => "Only documents that failed can be retried.",
  [ErrorCode.DOCUMENT_UNREADABLE]: () => "This file isn't UTF-8 text, so it can't be shown here.",

  // 等多久都不会好: 是部署问题, 不要让用户 "稍后再试". 本地开发时顺便提示怎么修
  [ErrorCode.LLM_NOT_CONFIGURED]: () =>
    "Q&A isn't set up on this server yet." +
    (IS_DEV ? " Set ASKFOLIO_LLM_API_KEY in services/api/.env, then restart the backend." : ""),
  [ErrorCode.LLM_UNAVAILABLE]: () => "The model is busy right now. Try again in a moment.",
  [ErrorCode.LLM_REQUEST_REJECTED]: () => "The model rejected the request. This is a problem on our side.",
  [ErrorCode.FREE_TURNS_EXHAUSTED]: () =>
    "You've used today's free answers. Add your own API key in Settings, or come back tomorrow.",
  [ErrorCode.USER_LLM_REJECTED]: () =>
    "Your model provider rejected the request. Check your API key, balance and model name in Settings.",

  [ErrorCode.CREDENTIALS_NOT_CONFIGURED]: () => "Saving API keys isn't set up on this server yet.",
  [ErrorCode.API_KEY_REQUIRED]: () => "Enter an API key for this provider.",
};
