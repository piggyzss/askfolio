/**
 * 我的知识库 (提问页的知识库切换, 知识库页的列表). withDocuments: 顺便取每个知识库的文档 (知识库页要显示文件数和小文档图标),
 * 知识库不多 (个位数), 每个一个请求, 并行发. 每次切到这个标签都重新取一次 (网页上可能新建 / 上传过).
 */

import type { Document, KnowledgeBase } from "@askfolio/core/api";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { listDocuments, listKnowledgeBases } from "@/api/client";

export type LibraryItem = { kb: KnowledgeBase; documents: Document[] };

export function useLibraries({ withDocuments = false } = {}) {
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { items: kbs } = await listKnowledgeBases();
      const docs = withDocuments ? await Promise.all(kbs.map((kb) => listDocuments(kb.id).then((p) => p.items).catch(() => []))) : [];
      setItems(kbs.map((kb, i) => ({ kb, documents: docs[i] ?? [] })));
      setError(false);
    } catch {
      setError(true);
    }
  }, [withDocuments]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return { items, error, refreshing, refresh };
}
