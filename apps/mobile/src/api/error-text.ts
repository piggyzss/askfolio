/**
 * 出错时给用户看的一句话, 所有页面都走这里 (兜底文案各挑各的, 会出现上传失败显示成「登录失败」).
 * 后端返回的错误 (ApiError) 按错误码翻译; 别的 (网络断了, 手机本地出错) 用 fallback, 默认「出了点问题，请重试」.
 */

import { errorMessage, isApiError } from "@askfolio/core/api";
import type { Dictionary } from "@askfolio/core/locales";

export function errorText(e: unknown, t: Dictionary, fallback: string = t.mobile.failed): string {
  return isApiError(e) ? errorMessage(e, t) : fallback;
}
