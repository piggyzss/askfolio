/**
 * 后端错误在前端的唯一入口: 解析错误响应, 决定给用户看什么.
 *
 * 后端所有失败响应都是同一个形状 {code, message, data: null, retryable, details}
 * (和成功响应同一个外壳, 见后端 core/schemas.py; 流式问答中途出错时, error 事件的 data 是去掉 data 字段的同一个形状).
 * 分工是:
 *   code      判断发生了什么 - 只看它, 不看 HTTP 状态码 (同一个 503 可能是 "没配置" 也可能是 "暂时忙")
 *   message   写给开发者的英文, 进日志, 不展示给用户
 *   details   拼文案用的参数 (文件大小上限, 允许的类型...)
 *
 * 给用户看的文案在前端按错误码维护, 而不是由后端返回: 同一个错误在不同页面可以说不同的话.
 * 文案在 locales/<语言>/errors.ts 的 codes 里 (中英两份), 错误码和文案的对应在本文件的 MESSAGES. MESSAGES 的类型是 Record<ErrorCode, ...> -
 * 后端新增一个错误码, 跑完 pnpm gen:api, 这里缺了对应文案就会编译失败.
 *
 * 这个文件在共享包里: 网页 (浏览器和服务端) 和手机 App 都用它, 所以只依赖共享包自己 (不碰 Next / React Native).
 */

import type { components } from "./api-types";
import { ErrorCode } from "./error-codes";
import { formatBytes } from "../format";
import type { Dictionary } from "../locales";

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

/**
 * 这个错误值不值得自动重试一次, 等多少毫秒. null = 不自动重试 (直接给用户看错误).
 *
 * 只认一种: 模型那边人多 (LLM_UNAVAILABLE), 而且后端说了几秒后再试 (details.retry_after, 后端全局闸门满了时带).
 * 这种多半几秒后就有空位, 用户不用看到「稍后再试」再自己点. 只重试一次: 还是满的就说明真忙, 告诉用户.
 * 最多等 MAX_AUTO_RETRY_MS: 后端给的数字再大也不让用户干等.
 */
export const MAX_AUTO_RETRY_MS = 10_000;

export function autoRetryDelay(error: Pick<ErrorBody, "code" | "details">): number | null {
  const after = error.details?.retry_after;
  if (error.code !== ErrorCode.LLM_UNAVAILABLE || typeof after !== "number" || after <= 0) return null;
  return Math.min(after * 1000, MAX_AUTO_RETRY_MS);
}

/**
 * 给用户看的一句话, 按界面语言.
 *
 * 第二个参数是这次请求的文案 (整份 Dictionary 就行, 只用到其中的 errors):
 *   客户端组件:   const t = useT();        errorMessage(e, t)
 *   服务端 (组件, Server Action, Route Handler):  const t = await getT();  errorMessage(e, t)
 * 这个文件服务端和浏览器都会用, 不能自己调 useT() / getT(), 所以由调用方传进来.
 */
export function errorMessage(error: Pick<ErrorBody, "code" | "details">, t: Pick<Dictionary, "errors">): string {
  const m = t.errors.codes;
  // 后端比前端先部署, 带来了一个前端还不认识的错误码时, MESSAGES 里会查不到
  return (MESSAGES[error.code] ?? MESSAGES[ErrorCode.INTERNAL_ERROR])(error.details ?? {}, m);
}

const IS_DEV = process.env.NODE_ENV === "development";

/** 新的上限类错误码只带统一的 details.quota (limits.ts), 不带旧版本 App 读的顶层 limit */
const quotaLimit = (d: Details): number | undefined => {
  const limit = (d.quota as { limit?: unknown } | undefined)?.limit;
  return typeof limit === "number" ? limit : undefined;
};

// 错误码 → 文案 (文案本身在 locales/<语言>/errors.ts 的 codes 里)
const MESSAGES: Record<ErrorCode, (details: Details, m: Dictionary["errors"]["codes"]) => string> = {
  [ErrorCode.INTERNAL_ERROR]: (_, m) => m.internal,
  [ErrorCode.VALIDATION_FAILED]: (_, m) => m.validationFailed,
  [ErrorCode.UNAUTHORIZED]: (_, m) => m.unauthorized,
  [ErrorCode.ROUTE_NOT_FOUND]: (_, m) => m.notAvailable,
  [ErrorCode.METHOD_NOT_ALLOWED]: (_, m) => m.notAvailable,

  [ErrorCode.KB_NOT_FOUND]: (_, m) => m.kbNotFound,
  // 提问框按页面上的文档状态自己解释原因 (ask-panel 的 BLOCKERS), 这两条只是兜底
  [ErrorCode.KB_HAS_NO_DOCUMENTS]: (_, m) => m.kbHasNoDocuments,
  [ErrorCode.KB_NOT_READY]: (_, m) => m.kbNotReady,
  // 分享链接先关着 (后端 ASKFOLIO_SHARE_LINKS_ENABLED); 界面入口也藏起来了, 这条只是兜底
  [ErrorCode.SHARE_LINKS_UNAVAILABLE]: (_, m) => m.shareLinksUnavailable,
  // 公共知识库: 没添加就想提问 / 练习 (界面上一般直接显示「添加」按钮, 这条是兜底); 添加的个数到上限
  [ErrorCode.PUBLIC_LIBRARY_NOT_ADDED]: (_, m) => m.publicLibraryNotAdded,
  [ErrorCode.PUBLIC_LIBRARY_LIMIT]: (d, m) => {
    const limit = quotaLimit(d);
    return limit === undefined ? m.publicLibraryLimit : m.publicLibraryLimitOf(limit);
  },

  [ErrorCode.DOCUMENT_NOT_FOUND]: (_, m) => m.documentNotFound,
  [ErrorCode.UNSUPPORTED_FILE_TYPE]: (d, m) =>
    Array.isArray(d.allowed) ? m.unsupportedFileTypeOf(d.allowed.map(String)) : m.unsupportedFileType,
  [ErrorCode.FILE_TOO_LARGE]: (d, m) =>
    typeof d.max_bytes === "number" ? m.fileTooLargeMax(formatBytes(d.max_bytes)) : m.fileTooLarge,
  [ErrorCode.DOCUMENT_NOT_RETRYABLE]: (_, m) => m.documentNotRetryable,
  [ErrorCode.DOCUMENT_UNREADABLE]: (_, m) => m.documentUnreadable,
  // 正文字数超了: 主句说上限和怎么办, 这份有多少字在提示组件的小字里 (limits.ts 的 limitLine)
  [ErrorCode.DOCUMENT_TOO_LONG]: (d, m) => {
    const limit = quotaLimit(d);
    return limit === undefined ? m.documentTooLong : m.documentTooLongMax(limit.toLocaleString("en-US"));
  },
  // 网页导入: 后端在 details.reason 里说为什么不能导入, 每种原因一句人话 (告诉用户能怎么办); 不认识的原因用通用的一句
  [ErrorCode.WEB_PAGE_NOT_IMPORTABLE]: (d, m) => {
    const w = m.webPage;
    if (d.reason === "daily_limit" && typeof d.limit === "number") return w.dailyLimitOf(d.limit);
    // 只取字符串 (dailyLimitOf 是函数, 原型上的 toString 之类也是函数, 都不会被当成一句话)
    const text = typeof d.reason === "string" ? (w as Record<string, unknown>)[d.reason] : undefined;
    return typeof text === "string" ? text : w.generic;
  },

  // 等多久都不会好: 是部署问题, 不要让用户 "稍后再试". 本地开发时顺便提示怎么修
  [ErrorCode.LLM_NOT_CONFIGURED]: (_, m) => m.llmNotConfigured + (IS_DEV ? m.llmNotConfiguredDevHint : ""),
  [ErrorCode.LLM_UNAVAILABLE]: (_, m) => m.llmUnavailable,
  [ErrorCode.LLM_REQUEST_REJECTED]: (_, m) => m.llmRequestRejected,
  // 只用网页的人 (没在手机 App 里登录过) 每天少几次: 说清楚是几次、在 App 里登录后能有几次, 不只说「用完了」
  [ErrorCode.FREE_TURNS_EXHAUSTED]: (d, m) =>
    typeof d.limit === "number" && typeof d.app_limit === "number"
      ? m.freeTurnsExhaustedWeb(d.limit, d.app_limit)
      : m.freeTurnsExhausted,
  // 全平台今天的模型预算用完了 (熔断), 不是这个人用多了: 说清楚, 并告诉他自己的 key 照样能用
  [ErrorCode.PLATFORM_BUDGET_EXHAUSTED]: (_, m) => m.platformBudgetExhausted,
  [ErrorCode.TOO_MANY_ANSWERS]: (_, m) => m.tooManyAnswers,
  [ErrorCode.USER_LLM_REJECTED]: (_, m) => m.userLlmRejected,

  [ErrorCode.CREDENTIALS_NOT_CONFIGURED]: (_, m) => m.credentialsNotConfigured,
  [ErrorCode.API_KEY_REQUIRED]: (_, m) => m.apiKeyRequired,
  [ErrorCode.PURCHASE_INVALID]: (_, m) => m.purchaseInvalid,
  [ErrorCode.PURCHASE_TAKEN]: (_, m) => m.purchaseTaken,

  [ErrorCode.PHONE_CODE_INVALID]: (_, m) => m.phoneCodeInvalid,
  [ErrorCode.PHONE_CODE_TOO_FREQUENT]: (d, m) =>
    typeof d.retry_after === "number" ? m.phoneCodeTooFrequentIn(d.retry_after) : m.phoneCodeTooFrequent,
  [ErrorCode.PHONE_NUMBER_REJECTED]: (_, m) => m.phoneNumberRejected,
  [ErrorCode.PHONE_SIGN_IN_UNAVAILABLE]: (_, m) => m.phoneSignInUnavailable,
  // 手机 App 的令牌登录 (网页用不到, 但共用这张表: App 也从这里取文案)
  [ErrorCode.ACCESS_TOKEN_INVALID]: (_, m) => m.sessionExpired,
  [ErrorCode.SESSION_EXPIRED]: (_, m) => m.sessionExpired,
  [ErrorCode.SIGN_IN_CODE_INVALID]: (_, m) => m.signInCodeInvalid,
  [ErrorCode.APPLE_TOKEN_INVALID]: (_, m) => m.appleSignInFailed,
  [ErrorCode.TOKEN_SIGN_IN_UNAVAILABLE]: (_, m) => m.signInUnavailable,
  [ErrorCode.APPLE_SIGN_IN_UNAVAILABLE]: (_, m) => m.appleSignInUnavailable,
  // 扫码登录网页
  [ErrorCode.QR_LOGIN_NOT_FOUND]: (_, m) => m.qrLoginNotFound,
  [ErrorCode.APP_REQUIRED]: (_, m) => m.appRequired,
  // 账号绑定 (设置页「登录方式」)
  [ErrorCode.SIGN_IN_METHOD_IN_USE]: (_, m) => m.signInMethodInUse,
  [ErrorCode.LAST_SIGN_IN_METHOD]: (_, m) => m.lastSignInMethod,
  [ErrorCode.SIGN_IN_METHOD_EXISTS]: (_, m) => m.signInMethodExists,
  [ErrorCode.WEB_ONLY]: (_, m) => m.webOnly,
  // 个人访问令牌 (设置页「连接」: Claude Code / Cursor 通过 MCP 查知识库)
  [ErrorCode.ACCESS_TOKEN_LIMIT]: (_, m) => m.accessTokenLimit,
  // 网页上一般不弹这条: 设置页的「连接」认出这个错误码, 直接换成解锁说明
  [ErrorCode.ACCESS_TOKEN_REQUIRES_APP]: (_, m) => m.accessTokenRequiresApp,

  // 网页上一般不弹这条: Learn 标签和报告页认出这个错误码, 直接换成解锁说明
  [ErrorCode.LEARN_REQUIRES_APP]: (_, m) => m.learnRequiresApp,
  [ErrorCode.ROUND_NOT_FOUND]: (_, m) => m.roundNotFound,
  [ErrorCode.EXAM_NOT_FOUND]: (_, m) => m.examNotFound,
  [ErrorCode.EXAM_SUBMITTED]: (_, m) => m.examSubmitted,
  [ErrorCode.REVIEW_CARD_NOT_FOUND]: (_, m) => m.reviewCardNotFound,
  [ErrorCode.GRAPH_BUILDING]: (_, m) => m.graphBuilding,
  [ErrorCode.CODING_EXERCISE_NOT_FOUND]: (_, m) => m.codingNotFound,
  [ErrorCode.SANDBOX_UNAVAILABLE]: (_, m) => m.sandboxUnavailable,
  [ErrorCode.ROUND_ANSWER_CONFLICT]: (_, m) => m.roundAnswerConflict,
  [ErrorCode.NOTHING_TO_LEARN]: (_, m) => m.nothingToLearn,
  [ErrorCode.LEARN_ROUNDS_EXHAUSTED]: (_, m) => m.learnRoundsExhausted,
  [ErrorCode.LEARN_GENERATION_FAILED]: (_, m) => m.learnGenerationFailed,
  [ErrorCode.SECTION_NOT_FOUND]: (_, m) => m.sectionNotFound,
  [ErrorCode.REPORT_NOT_FOUND]: (_, m) => m.reportNotFound,
  [ErrorCode.ROUND_CALL_LIMIT]: (_, m) => m.roundCallLimit,

  [ErrorCode.AVATAR_NOT_FOUND]: (_, m) => m.avatarNotFound,
  [ErrorCode.AVATAR_TOO_LARGE]: (_, m) => m.avatarTooLarge,
  [ErrorCode.AVATAR_UNSUPPORTED]: (_, m) => m.avatarUnsupported,

  [ErrorCode.MEMORY_NOT_FOUND]: (_, m) => m.memoryNotFound,

  [ErrorCode.PHOTO_PAGE_NOT_FOUND]: (_, m) => m.photoPageNotFound,
  [ErrorCode.PHOTO_UNSUPPORTED]: (_, m) => m.photoUnsupported,
  [ErrorCode.PHOTO_TOO_BLURRY]: (_, m) => m.photoTooBlurry,
  [ErrorCode.PHOTO_UNREADABLE]: (_, m) => m.photoUnreadable,
  [ErrorCode.PHOTO_PAGES_EXHAUSTED]: (d, m) => (typeof d.limit === "number" ? m.photoPagesExhaustedMax(d.limit) : m.photoPagesExhausted),
  [ErrorCode.PHOTOS_UNAVAILABLE]: (_, m) => m.photosUnavailable,
  // 存满了: kind = documents (份数) | pages (页数); limit 是上限, 已有的文档照常能用
  // 新后端带统一的 quota; 网页和后端分开部署, 有几分钟新网页会碰上旧后端 (只有顶层的 kind / limit), 两种都认
  [ErrorCode.STORAGE_LIMIT_REACHED]: (d, m) => {
    const limit = quotaLimit(d) ?? (typeof d.limit === "number" ? d.limit : undefined);
    if (limit === undefined) return m.storageFull;
    const pages = (d.quota as { kind?: unknown } | undefined)?.kind === "stored_pages" || d.kind === "pages";
    return pages ? m.storagePagesFull(limit) : m.storageDocumentsFull(limit);
  },
};
