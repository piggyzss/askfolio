/**
 * 知识库数据, 学习 / 提问 / 知识库标签 / 我的 四个标签页共用一份:
 * 一页上传了, 别的页马上看得到, 也不会每页各取一遍.
 *
 * 每个知识库一项: kb 本身 + 文档列表 (文件名、大小、上传和索引的状态).
 * 这里只管知识库和文件, 不碰学习: 学习总览是学习模块自己取的 (features/learn/store.ts),
 * 这个目录不引用 features/learn 和学习接口 (boundaries.test.ts 守着).
 * 知识库不多 (个位数), 每个知识库一个请求, 并行发.
 * 添加着的公共知识库 (平台收录的开源文档) 也在这份数据里, 排在自己的后面: kb.catalog 有值的就是公共库
 * (切换抽屉按它分「我的知识库」「公共知识库」两组, 知识库标签按它显示只读的样子).
 *
 *   useLibraryData()   读这份数据; 用它的页面每次切过来都会重新取一次 (网页上可能新建 / 上传过)
 *   reloadLibraries()  上传 / 新建 / 删除之后调: 重新取一遍, 所有页面一起更新
 *   reloadLibrary(id)  只重新取一个知识库 (知识库标签上有文档在处理时每 2 秒取一次, 不用把所有知识库都取一遍)
 * 同一时间只有一次「全部重新取」在跑: 几个页面同时要, 共用这一次.
 */

import type { Document, KnowledgeBase, PublicLibrary } from "@askfolio/core/api";
import { useFocusEffect } from "expo-router";
import { useCallback, useSyncExternalStore } from "react";
import { listAddedLibraries, listDocuments, listKnowledgeBases } from "@/api/client";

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

/** 公共库 → 和自己的知识库同一个形状 (界面上大部分地方不用区分); catalog 有值 = 公共库 */
export function asKnowledgeBase(p: PublicLibrary): KnowledgeBase {
  return {
    id: p.id,
    owner_id: "",
    name: p.name,
    description: p.description,
    visibility: "public",
    document_count: p.document_count,
    created_at: p.catalog.checked_at,
    catalog: p.catalog,
  };
}

let inflight: Promise<void> | null = null;

export function reloadLibraries(): Promise<void> {
  inflight ??= (async () => {
    try {
      // 公共库取不到 (旧后端没有这个接口) 就当没有, 不影响自己的知识库
      const [{ items: kbs }, added] = await Promise.all([listKnowledgeBases(), listAddedLibraries().catch(() => [])]);
      const all = [...kbs, ...added.map(asKnowledgeBase)];
      set({ items: await Promise.all(all.map(fetchOne)), error: false });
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
