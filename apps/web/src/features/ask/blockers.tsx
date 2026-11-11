/**
 * 提问框什么时候能用, 以及每种情况的文案 (输入框里的占位文字 + 还没提问时下面的说明).
 *
 * 没有可用文档时为什么不能问: 页面已经拿到了文档统计, 不用等用户问了才报错.
 * 和后端 KB_HAS_NO_DOCUMENTS / KB_NOT_READY 是同一个判断.
 */

import type { DocumentSummary } from "@/types/documents";

type Blocker = "empty" | "indexing" | "failed";

function blockerOf({ total, ready, inFlight }: DocumentSummary): Blocker | null {
  if (ready > 0) return null;
  if (total === 0) return "empty";
  return inFlight ? "indexing" : "failed";
}

type AskCopy = { placeholder: string; note: React.ReactNode };

const BLOCKERS: Record<Blocker, AskCopy> = {
  empty: {
    placeholder: "Upload a document to start asking…",
    note: (
      <>
        This knowledge base has no documents yet. <span className="text-ink">Upload one</span> to start asking
        questions.
      </>
    ),
  },
  indexing: {
    placeholder: "Waiting for your documents to finish processing…",
    note: (
      <>
        Your documents are <span className="text-ink">still being processed</span>. You can ask once one is ready.
      </>
    ),
  },
  failed: {
    placeholder: "No documents are ready to answer from…",
    note: (
      <>
        None of your documents could be processed. <span className="text-ink">Retry or replace them</span> in the
        documents list.
      </>
    ),
  },
};

const READY: AskCopy = {
  placeholder: "Ask anything about this knowledge base…",
  // 检索已接通 (Day 6): 回答只依据这个知识库的文档, 每句话标着出处
  note: (
    <>
      Answers come from your documents, with <span className="text-ink">sources you can open</span>.
    </>
  ),
};

/** blocked: 现在不能提问; 文案按能不能问 (不能的话, 为什么) 选 */
export function askCopy(documents: DocumentSummary): AskCopy & { blocked: boolean } {
  const blocker = blockerOf(documents);
  return { blocked: blocker !== null, ...(blocker ? BLOCKERS[blocker] : READY) };
}
