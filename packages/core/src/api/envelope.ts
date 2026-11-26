/**
 * 拆后端响应的外壳, 网页 (lib/api/client.ts, lib/auth/backend.ts) 和手机 App (api/client.ts) 共用
 *
 * openapi-fetch 不抛异常, 而是返回 { data, error, response }: 4xx/5xx 时 error 有值, data 是 undefined.
 * 这里统一检查一次, 把错误变成 ApiError 抛出; 成功响应都包在外壳里 ({code: 0, message: "ok", data},
 * 见后端 core/schemas.py 的 Resp), 外壳只在这里拆掉, 调用方拿到的直接是资源本身.
 *
 * action: 这是哪个操作 (可选), 加在错误信息前面, 只为了日志好读; 给用户看的文案由 errors.ts 按 code 决定.
 */

import { ApiError, toErrorBody } from "./errors";

type Result<T> = { data?: T; error?: unknown; response: { status: number; ok: boolean } };

function toApiError(error: unknown, status: number, action?: string): ApiError {
  const body = toErrorBody(error, status);
  return new ApiError(status, action ? { ...body, message: `${action} failed: ${body.message}` } : body);
}

/** 只检查成功与否, 不拆外壳 (比如流式问答: 响应体是 SSE 流, 不是 JSON 外壳) */
export function checked<T>({ data, error, response }: Result<T>, action?: string): T {
  if (error !== undefined || data === undefined) throw toApiError(error, response.status, action);
  return data;
}

/** 检查成功与否, 再拆掉外壳 */
export function unwrap<T>(result: Result<{ data: T }>, action?: string): T {
  return checked(result, action).data;
}

/** 没有响应体的接口 (204 No Content): 只检查成功与否 */
export function unwrapEmpty({ error, response }: { error?: unknown; response: { status: number; ok: boolean } }, action?: string): void {
  if (!response.ok) throw toApiError(error, response.status, action);
}
