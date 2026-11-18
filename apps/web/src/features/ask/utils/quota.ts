/**
 * 提问框左下角 ⓘ 里的额度说明: 这次用谁的模型, 免费额度还剩多少.
 * 规则和后端 services/llm_access.py 的 acquire 一致 (先看 "总是用我的 key", 再看免费额度, 最后才是自己的 key).
 *
 * 分两步: 页面 (服务端) 用 quotaSummary 算出 "是哪种情况 + 几个数", 提问框 (客户端) 用 quotaText 按当前语言拼成一句话.
 * 不在服务端直接拼好字符串: 文案在客户端按语言取, 和提问框的其他文字一致.
 */

import type { LlmSettings } from "@/lib/api/client";
import { formatDate } from "@askfolio/core/format";
import type { Dictionary } from "@askfolio/core/locales";

export type Quota =
  | { kind: "own"; model: string }
  | { kind: "unavailable" }
  | { kind: "free"; left: number; limit: number; model: string; resetsAt: string; ownModel?: string };

export function quotaSummary({ credential, prefer_own_key, free_turns: free }: LlmSettings): Quota {
  if (credential && (prefer_own_key || !free.available)) return { kind: "own", model: credential.model };
  if (!free.available) return { kind: "unavailable" };
  return {
    kind: "free",
    left: Math.max(free.limit - free.used, 0),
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
