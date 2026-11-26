/**
 * 系统打开 App 时给的地址, 在交给 expo-router 之前先过一遍 (冷启动、App 已经开着都会经过这里).
 * 两种不是页面地址的情况要改写, 不然会落到「找不到页面」:
 *   askfolio://dataUrl=askfolioShareKey...  iOS 分享扩展把文件交给 App (expo-share-intent; 文件本身在 _layout.tsx 的 ShareBridge 里收)
 *   file:// 或 content://                    「用其他应用打开」(iOS 拷进 Documents/Inbox 的文件, 安卓的打开方式): 记下这个文件
 * 两种都跳到上传页 /share. 其余地址 (askfolio://qr/<id> 等) 原样交给路由. 这里不能抛错.
 */

import { getShareExtensionKey } from "expo-share-intent";
import { incomingFromUri, setIncoming } from "@/features/share/incoming";

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (path.includes(`dataUrl=${getShareExtensionKey()}`)) return "/share";
    if (path.startsWith("file://") || path.startsWith("content://")) {
      setIncoming(incomingFromUri(path));
      return "/share";
    }
    return path;
  } catch {
    return "/";
  }
}
