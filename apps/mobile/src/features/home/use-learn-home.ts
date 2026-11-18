/**
 * 学习首页的数据: 所有知识库 + 每个知识库的 Learn 总览, 再按 home-model.ts 的规则算出首页要显示的东西.
 * 知识库不多 (个位数), 每个知识库一个请求, 并行发.
 */

import { useCallback, useEffect, useState } from "react";
import { getLearnOverview, listKnowledgeBases } from "@/api/client";
import { buildHome, type LearnHome, summarize } from "./home-model";

export type { Library, LearnHome } from "./home-model";

export function useLearnHome() {
  const [data, setData] = useState<LearnHome | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { items } = await listKnowledgeBases();
      const libraries = await Promise.all(items.map(async (kb) => summarize(kb, await getLearnOverview(kb.id))));
      setData(buildHome(libraries));
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return { data, error, refreshing, refresh };
}
