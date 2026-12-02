/**
 * 这次提问用谁的模型, 免费额度还剩多少: 网页 (提问框左下角 ⓘ) 和手机 App (「我的」里的模型和用量) 共用
 * 规则和后端 settings/services/llm_access.py 的 acquire 一致 (先看 "总是用我的 key", 再看免费额度, 最后才是自己的 key).
 *
 * 分两步: 先用 quotaSummary 算出 "是哪种情况 + 几个数", 再用 quotaText 按当前语言拼成一句话.
 * 网页上前一步在服务端 (页面), 后一步在客户端 (提问框): 文案按客户端的语言取, 和提问框的其他文字一致.
 */

import type { LlmSettings } from "./api";
import { formatDate } from "./format";
import type { Dictionary } from "./locales";

export type Quota =
  | { kind: "own"; model: string }
  | { kind: "unavailable" }
  | { kind: "free"; left: number; limit: number; model: string; resetsAt: string; ownModel?: string };

/** 今天的免费回答还剩几次 (调低了上限时已用的可能比上限多, 不会是负数) */
export function freeLeft(free: { limit: number; used: number }): number {
  return Math.max(free.limit - free.used, 0);
}

/**
 * 免费回答今天还剩几成 (0–1): 进度条画「还剩」, 和星星方块的条同一个方向 (用掉一次短一截).
 * 夹在 0–1: 每日次数配成 0, 或调低次数后已用数超过上限时, 条也不会越界
 */
export function freeLeftShare(free: { limit: number; used: number }): number {
  return free.limit > 0 ? Math.min(1, freeLeft(free) / free.limit) : 0;
}

export function quotaSummary({ credential, prefer_own_key, free_turns: free }: LlmSettings): Quota {
  if (credential && (prefer_own_key || !free.available)) return { kind: "own", model: credential.model };
  if (!free.available) return { kind: "unavailable" };
  return {
    kind: "free",
    left: freeLeft(free),
    limit: free.limit,
    model: free.model,
    resetsAt: free.resets_at,
    ownModel: credential?.model,
  };
}

export function quotaText(quota: Quota, t: Dictionary["ask"]["quota"], locale: "en" | "zh" = "en"): string {
  if (quota.kind === "own") return t.ownKey(quota.model);
  if (quota.kind === "unavailable") return t.unavailable;
  const then = quota.ownModel ? t.thenOwnKey(quota.ownModel) : t.thenAddKey;
  return t.free({ ...quota, resets: formatDate(quota.resetsAt, locale) }) + then;
}
