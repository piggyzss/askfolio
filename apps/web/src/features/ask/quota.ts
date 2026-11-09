/**
 * 提问框左下角 ⓘ 里的额度说明: 这次用谁的模型, 免费额度还剩多少.
 * 规则和后端 services/llm_access.py 的 acquire 一致 (先看 "总是用我的 key", 再看免费额度, 最后才是自己的 key).
 */

import type { LlmSettings } from "@/lib/api/client";
import { formatDate } from "@/lib/format";

export function quotaSummary({ credential, prefer_own_key, free_turns: free }: LlmSettings): string {
  if (credential && (prefer_own_key || !free.available)) {
    return `Answers use your own key (${credential.model}).`;
  }
  if (!free.available) {
    return "Free answers aren't available on this server. Add your own API key in Settings to ask questions.";
  }
  const left = Math.max(free.limit - free.used, 0);
  const then = credential
    ? `After that, your own key takes over (${credential.model}).`
    : "After that, add your own API key in Settings to keep asking.";
  return `${left} of ${free.limit} free answers left today (${free.model}). Resets ${formatDate(free.resets_at)}. ${then}`;
}

