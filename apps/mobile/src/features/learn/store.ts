/**
 * 学习模块自己的数据: 每个知识库一份学习总览 (掌握几节、下一节、没做完的一轮), 按知识库 id 存.
 * 和知识库模块的数据 (features/libraries/store.ts: 知识库 + 文件和处理状态) 分开:
 *   - 知识库标签只关心文件传上去、索引好了没有, 不取学习总览; 学习接口出错也不影响它
 *   - 依赖方向只有一个: 学习模块可以知道「有哪些知识库」(传进来的 kb), 知识库模块不引用这里
 *     (features/libraries/boundaries.test.ts 守着这条)
 *
 *   useLearnLibrary(kb, readyDocs)  读一个知识库的学习总览; 切到用它的页面、换知识库、
 *                                    这个知识库「已就绪的文档数」变了 (新上传的处理好了 / 删了一份) 都会重新取
 *   reloadLearn(kb)                 重新取一个知识库的学习总览
 *   refreshLearn(kbId)              只有 id 时用 (改了题型设置之后): 已经取过的才重新取
 * 同一个知识库同一时间只有一次请求在跑, 几个页面同时要就共用这一次.
 */

import type { KnowledgeBase } from "@askfolio/core/api";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { getLearnOverview } from "@/api/client";
import { type Library, summarize } from "./summary";

type Entry = { library: Library | null; error: boolean };
const EMPTY: Entry = { library: null, error: false };

let entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
const inflight = new Map<string, Promise<void>>();

function set(kbId: string, next: Entry) {
  entries = new Map(entries).set(kbId, next);
  listeners.forEach((l) => l());
}

export function reloadLearn(kb: KnowledgeBase): Promise<void> {
  const running = inflight.get(kb.id);
  if (running) return running;
  const p = getLearnOverview(kb.id)
    .then((overview) => set(kb.id, { library: summarize(kb, overview), error: false }))
    // 取不到: 留着上一次的数据 (有的话), 只标出错
    .catch(() => set(kb.id, { library: entries.get(kb.id)?.library ?? null, error: true }))
    .finally(() => inflight.delete(kb.id));
  inflight.set(kb.id, p);
  return p;
}

export function refreshLearn(kbId: string): Promise<void> {
  const kb = entries.get(kbId)?.library?.kb;
  return kb ? reloadLearn(kb) : Promise.resolve();
}

export function useLearnLibrary(kb: KnowledgeBase | null | undefined, readyDocs: number) {
  const snapshot = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => entries,
  );
  const id = kb?.id;
  // kb 对象每次知识库数据重新取都会换, 只在 id / 名字变了时才用新的 (名字显示在学习页上)
  const name = kb?.name;
  useEffect(() => {
    if (kb) reloadLearn(kb);
  }, [id, name, readyDocs]);
  useFocusEffect(
    useCallback(() => {
      if (kb) reloadLearn(kb);
    }, [id]),
  );
  const entry = (id && snapshot.get(id)) || EMPTY;
  // 换了知识库, 新的还没取到时不拿旧知识库的数据充数
  const library = entry.library && entry.library.kb.id === id ? entry.library : null;
  return { library, error: entry.error, refresh: () => (kb ? reloadLearn(kb) : Promise.resolve()) };
}
