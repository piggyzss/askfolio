/**
 * Server Action 的返回形状: 全站只有这一种.
 *
 *   成功 { ok: true, data }
 *   失败 { ok: false, error: { code, details, retryable } }
 *
 * 为什么失败时只带错误码, 不带拼好的文字: 文案按浏览器当前的语言拼 (errorMessage(error, useT())),
 * 服务端不用先取一遍语言; 调用方也能按错误码区分 (比如「答案已经交过」要刷新, 别的错误只提示).
 *
 * 为什么返回而不是抛出: 预期内的失败 (key 填错了, 免费额度用完了, 连点了两下) 要留在页面上说清楚、让用户重试;
 * 抛出会冒泡到错误边界, 整个页面换成错误页.
 *
 * 这个文件没有 "use server": 它不是一个 Action, 是 Action 里用的工具函数 (客户端组件只导入它的类型).
 */

import { unstable_rethrow } from "next/navigation";
import { type ErrorBody, ErrorCode, isApiError, toErrorBody } from "@askfolio/core/api";

export type ActionError = Pick<ErrorBody, "code" | "details" | "retryable">;
export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: ActionError };

/** 不调后端就知道失败了 (表单字段没填等): 直接给一个错误码 */
export function fail(code: ErrorCode, details: ActionError["details"] = {}): { ok: false; error: ActionError } {
  return { ok: false, error: { code, details, retryable: false } };
}

/**
 * 跑一次后端调用, 把异常变成 ActionResult.
 *
 * expected 不给: 所有错误都变成失败结果 (后端的错误带着错误码; 其他的, 比如网络断了, 按内部错误处理, 也能重试).
 * expected 给了: 只有这几个错误码是「用户能自己解决的」, 变成失败结果; 其余的照样抛出, 交给错误边界.
 *
 * redirect() / notFound() 是靠抛特殊异常实现的, 不能被这里吃掉: 先 unstable_rethrow 放它们过去.
 */
export async function attempt<T>(run: () => Promise<T>, expected?: ErrorCode[]): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (e) {
    unstable_rethrow(e);
    if (expected && !isApiError(e, ...expected)) throw e;
    const body = isApiError(e) ? e : toErrorBody(null, 500);
    return { ok: false, error: { code: body.code, details: body.details, retryable: body.retryable } };
  }
}

/** 只关心成没成功、不需要返回值的调用 (删除, 保存设置): 成功时 data 是 null */
export async function attemptVoid(run: () => Promise<unknown>, expected?: ErrorCode[]): Promise<ActionResult> {
  return attempt(async () => {
    await run();
    return null;
  }, expected);
}
