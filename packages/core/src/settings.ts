/**
 * 设置里的几组选项 (网页设置页和手机偏好 / 模型页一样; 控件各端自己画).
 */

/** 每轮几道题 */
export const ROUND_LENGTHS = [5, 10, 15, 20] as const;
export type RoundLength = (typeof ROUND_LENGTHS)[number];

/** 回答的长短 */
export const ANSWER_LENGTHS = ["concise", "balanced", "detailed"] as const;

/** 回答用什么语言 (auto = 跟着问题) */
export const ANSWER_LANGUAGES = ["auto", "en", "zh"] as const;

/** 回答长度上限的几档 (token); 不选 = 用模型默认 */
export const OUTPUT_TOKEN_LIMITS = [1000, 2000, 4000, 8000, 16000] as const;

/** 1000 → 「1K」 */
export const tokenLabel = (n: number) => `${Math.round(n / 1000)}K`;
