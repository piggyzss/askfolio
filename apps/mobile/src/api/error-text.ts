/**
 * 出错时给用户看的一句话, 所有页面都走这里 (兜底文案各挑各的, 会出现上传失败显示成「登录失败」).
 * 后端返回的错误 (ApiError) 按错误码翻译; 别的 (网络断了, 手机本地出错) 用 fallback, 默认「出了点问题，请重试」.
 * 超过上限 / 额度用完的错误, 主句后面补一句什么时候重置 / 这份有多少字 (core 的 limitMessage, docs/ideas/platform/quota-notice.md).
 * 手机上先不放「升级 Pro」: iPhone App 里不能链到网页付款, 要等订阅做成 App 内购买.
 */

import { isApiError, limitMessage } from "@askfolio/core/api";
import type { Dictionary } from "@askfolio/core/locales";

export function errorText(e: unknown, t: Dictionary, fallback: string = t.mobile.failed): string {
  return isApiError(e) ? limitMessage(e, t) : fallback;
}
