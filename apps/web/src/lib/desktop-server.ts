import "server-only";

/**
 * 这个请求是不是从桌面 App (apps/desktop) 的窗口里来的: Electron 在 User-Agent 末尾加了
 * "AskfolioDesktop/版本 (mac|windows|linux)". 服务端渲染时就按它选外壳 (桌面布局), 打开页面不闪.
 *
 * 只用来决定 "长什么样", 不用来做权限判断: User-Agent 谁都能改.
 */

import { headers } from "next/headers";

export type DesktopPlatform = "mac" | "windows" | "linux";

export async function desktopPlatform(): Promise<DesktopPlatform | null> {
  const match = (await headers()).get("user-agent")?.match(/AskfolioDesktop\/[\w.-]+ \((mac|windows|linux)\)/);
  return match ? (match[1] as DesktopPlatform) : null;
}
