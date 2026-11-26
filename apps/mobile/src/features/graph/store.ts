/**
 * 知识点图谱的数据: 每个知识库一份, 按知识库 id 存. 全图页和领域页共用 (进领域页不用再取一次).
 *   useGraph(kbId)   读; 第一次用到时取, 以后先给存着的, 同时在后台再取一次 (网页上刚重新生成过也能看到)
 *   reloadGraph(id)  下拉刷新
 * 同一个知识库同一时间只有一次请求在跑.
 */

import type { KnowledgeGraph } from "@askfolio/core/api";
import { useEffect, useSyncExternalStore } from "react";
import { getGraph } from "@/api/client";

type Entry = { graph: KnowledgeGraph | null; error: boolean };
const EMPTY: Entry = { graph: null, error: false };

let entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
const inflight = new Map<string, Promise<void>>();

function set(kbId: string, next: Entry) {
  entries = new Map(entries).set(kbId, next);
  listeners.forEach((l) => l());
}

export function reloadGraph(kbId: string): Promise<void> {
  const running = inflight.get(kbId);
  if (running) return running;
  const p = getGraph(kbId)
    .then((graph) => set(kbId, { graph, error: false }))
    // 取不到: 留着上一次的 (有的话), 只标出错
    .catch(() => set(kbId, { graph: entries.get(kbId)?.graph ?? null, error: true }))
    .finally(() => inflight.delete(kbId));
  inflight.set(kbId, p);
  return p;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useGraph(kbId: string): Entry {
  const entry = useSyncExternalStore(subscribe, () => entries.get(kbId) ?? EMPTY);
  useEffect(() => {
    void reloadGraph(kbId);
  }, [kbId]);
  return entry;
}

/** 只读存着的 (领域页: 全图页已经取过了) */
export function useCachedGraph(kbId: string): KnowledgeGraph | null {
  return useSyncExternalStore(subscribe, () => entries.get(kbId)?.graph ?? null);
}
