/**
 * 从别的 App 进来的文件 (分享进来 / 「用其他应用打开」), 在上传页 (app/share.tsx) 传完或取消之前先存在这里.
 *
 * 两条路进来, 最后都变成一个「待上传的文件」:
 *   分享面板   iOS 分享扩展 / 安卓「分享」: expo-share-intent 把文件拷到 App 能读的地方, 在 _layout.tsx 的 ShareBridge 里收
 *   打开方式   iOS「用其他应用打开 / 拷贝到」(文件在 Documents/Inbox) / 安卓「打开方式」(content://):
 *             系统直接打开一个 file:// 或 content:// 地址, 在 app/+native-intent.ts 里收
 * 没登录时文件一直留着, 登录 (和同意 AI) 之后再跳上传页.
 * 文件是系统拷给我们的临时副本: 传完或取消都删掉 (discard), 不然会一直占手机空间.
 */

import { File } from "expo-file-system";
import { useSyncExternalStore } from "react";

export type IncomingFile = { uri: string; name: string; mimeType?: string; size?: number | null };

let pending: IncomingFile | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setIncoming(file: IncomingFile) {
  pending = file;
  emit();
}

/** 系统直接给的地址 (file:// 或 content://): 名字、类型、大小从文件本身读 (content:// 的名字要问系统, 不在地址里) */
export function incomingFromUri(uri: string): IncomingFile {
  try {
    const f = new File(uri);
    return { uri, name: readableName(f.name || lastSegment(uri)), mimeType: f.type || undefined, size: f.exists ? f.size : null };
  } catch {
    return { uri, name: readableName(lastSegment(uri)) };
  }
}

export function useIncoming(): IncomingFile | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => pending,
  );
}

/** 传完或取消: 清掉, 并删掉系统拷给我们的临时文件 (删不掉也不要紧: 系统清缓存时会删) */
export function discardIncoming() {
  const file = pending;
  pending = null;
  emit();
  if (!file || !file.uri.startsWith("file://")) return; // content:// 是别的 App 的文件, 不归我们删
  try {
    new File(file.uri).delete();
  } catch {
    // 已经没了, 或者没有权限
  }
}

function lastSegment(uri: string) {
  return uri.split(/[/?#]/).filter(Boolean).pop() ?? "document";
}

/** 编码过的名字 (%E5%AE%8C...) 还原; 不是合法的编码就原样返回 (iOS 的文件选择器、分享过来的文件名都可能是编码过的) */
export function readableName(name: string): string {
  if (!/%[0-9A-Fa-f]{2}/.test(name)) return name;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}
