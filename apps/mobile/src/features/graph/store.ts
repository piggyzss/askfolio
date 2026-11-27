/**
 * 知识点图谱的数据: 每个知识库一份, 按知识库 id 存 (api/keyed-store.ts). 全图页和点进去的页面共用 (进领域页不用再取一次).
 *   useGraph(kbId)                      读; 第一次用到时取, 以后先给存着的, 同时在后台再取一次 (网页上刚重新生成过也能看到)
 *   useGraph(kbId, { refresh: false })  从全图页点进去的页面 (领域、全屏地图、联系图): 存着就直接用, 没有才取
 *                                       (进程被系统收掉后恢复、从链接直接打开时没有存着的, 也能自己取到)
 *   reloadGraph(id)                     下拉刷新, 「再试一次」
 * 同一个知识库同一时间只有一次请求在跑.
 */

import type { KnowledgeGraph } from "@askfolio/core/api";
import { useEffect } from "react";
import { createKeyedStore } from "@/api/keyed-store";
import { getGraph } from "@/api/client";

const store = createKeyedStore<KnowledgeGraph>();

export function reloadGraph(kbId: string): Promise<void> {
  return store.load(kbId, () => getGraph(kbId));
}

export function useGraph(kbId: string, { refresh = true } = {}): { graph: KnowledgeGraph | null; error: boolean } {
  const entry = store.use(kbId);
  useEffect(() => {
    if (refresh || !store.get(kbId)?.value) void reloadGraph(kbId);
  }, [kbId, refresh]);
  return { graph: entry.value, error: entry.error };
}
