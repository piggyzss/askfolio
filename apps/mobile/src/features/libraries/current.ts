/**
 * 当前知识库: 学习、提问、知识库标签三个标签页共用一个 (在哪一页换, 另外两页跟着变), 记在本机.
 * 新建完知识库也写成新的那个 (app/new-library.tsx), 跳到知识库标签就选中它.
 * 用法: const id = useCurrentLibraryId(); const kb = pickCurrent(kbs, id); 换的时候 setCurrentLibrary(kb.id).
 */

import type { KnowledgeBase } from "@askfolio/core/api";
import { useSyncExternalStore } from "react";
import { loadSetting, saveSetting } from "@/auth/storage";

const KEY = "current_kb";

let current: string | null = null;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  loadSetting(KEY)
    .then((v) => {
      // 读到之前已经有人选过 (setCurrentLibrary) 就不覆盖
      if (current === null && v) {
        current = v;
        emit();
      }
    })
    .catch(() => null);
}

export function setCurrentLibrary(id: string) {
  current = id;
  emit();
  saveSetting(KEY, id).catch(() => null);
}

export function useCurrentLibraryId(): string | null {
  ensureLoaded();
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

/** 选中的那个; 没选过 (或者选过的被删了) 就先给一个有文档的, 再不行第一个 */
export function pickCurrent<T extends KnowledgeBase>(kbs: T[], id: string | null): T | null {
  return kbs.find((k) => k.id === id) ?? kbs.find((k) => k.document_count > 0) ?? kbs[0] ?? null;
}
