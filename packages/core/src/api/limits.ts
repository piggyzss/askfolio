/**
 * 「超过上限 / 额度用完」的错误, 三端共用一种解读 (docs/ideas/platform/quota-notice.md).
 *
 * 后端所有这类错误的 details 里都带同一个形状 (core/errors.py 的 quota_details):
 *   details.quota = { kind, limit, used, resets_at }
 * 前端只认这一个形状: 网页和手机各有一个提示组件, 显示
 *   ① 主句: 照旧是 errorMessage() 按错误码给的那句 (说清楚现在能做什么: 拆开、少选几页、明天再来)
 *   ② 一行小字: limitLine() 按 kind 补主句没说的:「08:00 重置。」「这份有 412,300 字。」
 *   ③ 「升级 Pro」按钮: 后端开关 features.upgrade_offer 开着、并且这种上限是订阅能放宽的 (UPGRADABLE) 才显示
 *
 * 叫 limit 不叫 quota: 共享包里 quota.ts 已经是「这次提问用谁的模型、免费回答还剩几次」, 两个不是一回事.
 */

import type { components } from "./api-types";
import type { Dictionary } from "../locales";
import { type ErrorBody, errorMessage } from "./errors";

const LIMIT_KINDS = [
  "ask",
  "learn",
  "photo_pages",
  "web_imports",
  "access_tokens",
  "file_size",
  "document_chars",
  "public_libraries",
  "stored_documents",
  "stored_pages",
  "stars",
] as const;
export type LimitKind = (typeof LIMIT_KINDS)[number];

/** 撞到的那个上限: 是哪种、上限多少、用了多少 (文件大小 / 字数时是「这一份有多少」)、什么时候恢复 */
export type LimitHit = {
  kind: LimitKind;
  limit: number;
  used: number;
  resetsAt: string | null;
  /** 只有 stars: 这一下要几颗、存着的 (不过期的) 还有几颗 */
  needed?: number;
  extra?: number;
};

/** 订阅能放宽的上限: 每天的次数、一份文档的字数、公共库个数 (Pro 25 个). 令牌个数、文件大小 (平台的请求体上限)、存储上限 (买断制, 所有人一样) 和订阅无关 */
export const UPGRADABLE: ReadonlySet<LimitKind> = new Set<LimitKind>(["ask", "learn", "photo_pages", "web_imports", "document_chars", "public_libraries"]);

const isKind = (k: unknown): k is LimitKind => (LIMIT_KINDS as readonly unknown[]).includes(k);

/** 错误里带的上限信息; 不是这类错误 (或后端还没带 quota 的旧版本) 返回 null */
export function limitOf(error: Pick<ErrorBody, "details">): LimitHit | null {
  const q = error.details?.quota as Record<string, unknown> | undefined;
  if (!q || typeof q !== "object") return null;
  const { kind, limit, used, resets_at } = q;
  if (!isKind(kind) || typeof limit !== "number" || typeof used !== "number") return null;
  const hit: LimitHit = { kind, limit, used, resetsAt: typeof resets_at === "string" ? resets_at : null };
  const { needed, extra } = error.details ?? {};
  if (kind === "stars" && typeof needed === "number" && typeof extra === "number") {
    hit.needed = needed;
    hit.extra = extra;
  }
  return hit;
}

/** 主句下面那行小字; 不按天、主句已经说全了的 (令牌个数、文件大小、公共库个数、存储) 返回 null. 时间按字典的语言显示 */
export function limitLine(hit: LimitHit, t: Pick<Dictionary, "errors">): string | null {
  if (hit.kind === "document_chars") return t.errors.limits.chars(hit.used);
  return hit.resetsAt ? t.errors.limits.resetsAt(hit.resetsAt) : null;
}

/** 入口旁边的「今天还剩 7 / 10」: 每天的额度 (后端 GET /import-quotas 给的 limit / used) */
export function leftToday(quota: { limit: number; used: number }, t: Pick<Dictionary, "errors">): string {
  return t.errors.limits.leftToday(Math.max(quota.limit - quota.used, 0), quota.limit);
}

/** 只能放一句话的地方 (弹出通知、输入框下面的一行): 主句 + 小字连在一起. 不是上限类的错误就只有主句 */
export function limitMessage(error: Pick<ErrorBody, "code" | "details">, t: Pick<Dictionary, "errors" | "stars">): string {
  const hit = limitOf(error);
  // 星星不够: 主句换成星星的说法 (错误码还是原来的「今天的免费次数用完了」, 那句话对星星不准)
  if (hit?.kind === "stars") return starsMessage(hit, t);
  const line = hit && limitLine(hit, t);
  return line ? `${errorMessage(error, t)} ${line}` : errorMessage(error, t);
}

/** 星星不够: 「星星在休息。这一下要 4 颗，现在有 2 颗。08:00 重置。」 */
export function starsMessage(hit: LimitHit, t: Pick<Dictionary, "errors" | "stars">): string {
  const left = Math.max(hit.limit - hit.used, 0) + (hit.extra ?? 0);
  const parts = [t.stars.out.sentence, hit.needed ? t.stars.out.needs(hit.needed, left) : null];
  if (hit.resetsAt) parts.push(t.errors.limits.resetsAt(hit.resetsAt));
  return parts.filter(Boolean).join(" ");
}

/** 显不显示「升级 Pro」: 后端开关开着 + 这种上限订阅能放宽 */
export function showUpgrade(hit: LimitHit, upgradeOffer: boolean): boolean {
  return upgradeOffer && UPGRADABLE.has(hit.kind);
}

/** 网页上出错时的提示: 一句话 + 要不要带「升级 Pro」链接 (各处的错误提示都用它, 不各自拼) */
export function limitNotice(
  error: Pick<ErrorBody, "code" | "details">,
  t: Pick<Dictionary, "errors" | "stars">,
  upgradeOffer: boolean,
): { text: string; upgrade: boolean } {
  const hit = limitOf(error);
  return { text: limitMessage(error, t), upgrade: !!hit && showUpgrade(hit, upgradeOffer) };
}

type Doc = Pick<components["schemas"]["Document"], "error_code" | "error_details">;

/** 处理失败的文档: 后端记了给用户看的错误码 (比如字数超了) 时, 拿去当错误显示; 没有就是 null (显示通用的「处理失败」) */
export function documentFailure(doc: Doc): Pick<ErrorBody, "code" | "details"> | null {
  if (doc.error_code == null) return null;
  return { code: doc.error_code as ErrorBody["code"], details: doc.error_details ?? {} };
}
