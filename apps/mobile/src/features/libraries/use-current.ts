/**
 * 学习 / 提问 / 知识库标签三个标签页共用的开头:
 *   useCurrentLibrary  共用的知识库数据 + 现在选中的那一个 + 上手到哪一步 (还没有文档时的引导)
 *   useSuggestions     一个知识库的建议问题 (全部; 三个一组由 @askfolio/core/ask 分); 换知识库时先清空再取
 *   useProcessingPoll  还有文档在排队 / 处理时, 每 2 秒只重新取这一个知识库, 都好了就停 (知识库标签, 知识库详情)
 */

import { summarizeDocuments } from "@askfolio/core/documents";
import type { Document } from "@askfolio/core/api";
import { useEffect, useState } from "react";
import { listSuggestions } from "@/api/client";
import { onboardingStep } from "@askfolio/core/documents";
import { pickCurrent, useCurrentLibraryId } from "./current";
import { reloadLibrary, useLibraryData } from "./store";

export function useCurrentLibrary() {
  const data = useLibraryData();
  const items = data.items ?? [];
  const currentKb = pickCurrent(
    items.map((x) => x.kb),
    useCurrentLibraryId(),
  );
  return {
    ...data,
    current: items.find((x) => x.kb.id === currentKb?.id) ?? null,
    /** 上手到哪一步 (@askfolio/core/documents 的 onboardingStep): 0 = 还没有知识库, 1 = 有知识库没文档, null = 已经有文档了. 还没取到数据时也是 null */
    step: data.items ? onboardingStep(items.map((x) => x.kb)) : null,
  };
}

export function useSuggestions(kbId: string | undefined): string[] {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    setList([]);
    if (!kbId) return;
    listSuggestions(kbId)
      .then((r) => setList(r.map((s) => s.question)))
      .catch(() => setList([]));
  }, [kbId]);
  return list;
}

/** 文档还在排队 / 处理中 */

export function useProcessingPoll(kbId: string | undefined, docs: Document[] | undefined) {
  const active = !!kbId && !!docs && summarizeDocuments(docs).inFlight;
  useEffect(() => {
    if (!active || !kbId) return;
    const timer = setInterval(() => reloadLibrary(kbId), 2000);
    return () => clearInterval(timer);
  }, [active, kbId]);
}
