/**
 * 按 id 存的共用数据 (每个知识库一份): 几个页面同时用同一份, 一处取到了别处马上看到.
 * 知识点图谱 (features/graph/store.ts) 和学习总览 (features/learn/store.ts) 都是这个样子, 以前各写了一遍.
 *
 *   const store = createKeyedStore<KnowledgeGraph>();
 *   store.load(kbId, () => getGraph(kbId))   取一次; 同一个 id 已经有请求在跑就共用那一次
 *   store.get(kbId)                          现在存着的 (不订阅, 在事件里用)
 *   store.use(kbId)                          在组件里读, 数据变了组件跟着重画
 * 每一份: { value, error }. 取不到时留着上一次的 value (有的话), 只把 error 标上: 页面不会突然变空.
 */

import { useSyncExternalStore } from "react";

export type KeyedEntry<V> = { value: V | null; error: boolean };

export function createKeyedStore<V>() {
  const EMPTY: KeyedEntry<V> = { value: null, error: false };
  let entries = new Map<string, KeyedEntry<V>>();
  const listeners = new Set<() => void>();
  const inflight = new Map<string, Promise<void>>();

  function set(key: string, next: KeyedEntry<V>) {
    entries = new Map(entries).set(key, next);
    listeners.forEach((l) => l());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    load(key: string, fetch: () => Promise<V>): Promise<void> {
      const running = inflight.get(key);
      if (running) return running;
      const p = fetch()
        .then((value) => set(key, { value, error: false }))
        .catch(() => set(key, { value: entries.get(key)?.value ?? null, error: true }))
        .finally(() => inflight.delete(key));
      inflight.set(key, p);
      return p;
    },
    get(key: string): KeyedEntry<V> | undefined {
      return entries.get(key);
    },
    /** key 为空 (还不知道是哪个知识库) 时给空的一份 */
    use(key: string | undefined): KeyedEntry<V> {
      return useSyncExternalStore(subscribe, () => (key ? entries.get(key) : undefined) ?? EMPTY);
    },
  };
}
