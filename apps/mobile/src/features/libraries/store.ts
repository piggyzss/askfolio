/**
 * 知识库数据, 学习 / 提问 / 知识库标签 / 我的 四个标签页共用一份:
 * 一页上传了, 别的页马上看得到, 也不会每页各取一遍.
 *
 * 每个知识库一项: kb 本身 + 文档列表 (文件名、大小、上传和索引的状态).
 * 这里只管知识库和文件, 不碰学习: 学习总览是学习模块自己取的 (features/learn/store.ts),
 * 这个目录不引用 features/learn 和学习接口 (boundaries.test.ts 守着).
 * 知识库不多 (个位数), 每个知识库一个请求, 并行发.
 *
 *   useLibraryData()   读这份数据; 用它的页面每次切过来都会重新取一次 (网页上可能新建 / 上传过)
 *   reloadLibraries()  上传 / 新建 / 删除之后调: 重新取一遍, 所有页面一起更新
 *   reloadLibrary(id)  只重新取一个知识库 (知识库标签上有文档在处理时每 2 秒取一次, 不用把所有知识库都取一遍)
 * 同一时间只有一次「全部重新取」在跑: 几个页面同时要, 共用这一次.
 */

import type { Document, KnowledgeBase } from "@askfolio/core/api";
import { useFocusEffect } from "expo-router";
import { useCallback, useSyncExternalStore } from "react";
import { listDocuments, listKnowledgeBases } from "@/api/client";

export type LibraryData = { kb: KnowledgeBase; documents: Document[] };
type State = { items: LibraryData[] | null; error: boolean; refreshing: boolean };

let state: State = { items: null, error: false, refreshing: false };
const listeners = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

async function fetchOne(kb: KnowledgeBase): Promise<LibraryData> {
  const documents = await listDocuments(kb.id).then((p) => p.items).catch(() => [] as Document[]);
  return { kb, documents };
}

let inflight: Promise<void> | null = null;

export function reloadLibraries(): Promise<void> {
  inflight ??= (async () => {
    try {
      const { items: kbs } = await listKnowledgeBases();
      set({ items: await Promise.all(kbs.map(fetchOne)), error: false });
    } catch {
      set({ error: true });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export async function reloadLibrary(kbId: string): Promise<void> {
  const current = state.items?.find((x) => x.kb.id === kbId);
  if (!current) return reloadLibraries();
  try {
    const fresh = await fetchOne({ ...current.kb });
    // 文档数跟着文档列表走 (知识库本身的字段要等下一次全部重新取)
    fresh.kb = { ...fresh.kb, document_count: fresh.documents.length };
    set({ items: state.items?.map((x) => (x.kb.id === kbId ? fresh : x)) ?? null });
  } catch {
    // 下一次轮询再试
  }
}

export function useLibraryData() {
  const snapshot = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
  // 每次切到用它的页面都重新取 (标签页切走不会卸载, 所以用 focus 而不是 mount)
  useFocusEffect(
    useCallback(() => {
      reloadLibraries();
    }, []),
  );
  const refresh = useCallback(async () => {
    set({ refreshing: true });
    await reloadLibraries();
    set({ refreshing: false });
  }, []);
  return { ...snapshot, refresh };
}
