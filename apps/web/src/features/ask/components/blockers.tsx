/**
 * 提问框什么时候能用, 以及每种情况的文案 (输入框里的占位文字 + 还没提问时下面的说明).
 * 文案在 packages/core/src/locales 的 ask.blockers, 说明里 *星号* 包住的是强调 (用 <Rich> 渲染).
 *
 * 没有可用文档时为什么不能问: 页面已经拿到了文档统计, 不用等用户问了才报错.
 * 和后端 KB_HAS_NO_DOCUMENTS / KB_NOT_READY 是同一个判断.
 */

import type { DocumentSummary } from "@/types/documents";
import type { Dictionary } from "@askfolio/core/locales";

type Blocker = "empty" | "indexing" | "failed";

function blockerOf({ total, ready, inFlight }: DocumentSummary): Blocker | null {
  if (ready > 0) return null;
  if (total === 0) return "empty";
  return inFlight ? "indexing" : "failed";
}

type AskCopy = { placeholder: string; note: string };

/** blocked: 现在不能提问; 文案按能不能问 (不能的话, 为什么) 选. ready 时的说明: 回答只依据这个知识库的文档, 每句话标着出处 */
export function askCopy(documents: DocumentSummary, t: Dictionary["ask"]["blockers"]): AskCopy & { blocked: boolean } {
  const blocker = blockerOf(documents);
  return { blocked: blocker !== null, ...t[blocker ?? "ready"] };
}
