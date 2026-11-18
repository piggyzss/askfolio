/**
 * 桌面端 (Electron, apps/desktop) 注入到网页里的接口: window.askfolioDesktop.
 * 只有在桌面 App 的窗口里才有; 普通浏览器里是 undefined, 网页照常工作.
 *
 * 由桌面 App 的 preload 脚本 (apps/desktop/src/preload.ts) 用 contextBridge 暴露, 范围故意很窄:
 * 网页只能请桌面 App 做这几件事, 碰不到 Node / Electron 的其他能力.
 */

export type DesktopBridge = {
  /** 在系统浏览器里用 GitHub / Google 登录, 登录完桌面窗口自动登录并打开 redirectTo */
  signIn: (provider: "github" | "google", redirectTo: string) => Promise<void>;
};

declare global {
  interface Window {
    askfolioDesktop?: DesktopBridge;
  }
}

/** 当前是不是在桌面 App 的窗口里 (是就返回桥). 只在浏览器里调用 (事件处理, effect) */
export function desktopBridge(): DesktopBridge | undefined {
  return typeof window === "undefined" ? undefined : window.askfolioDesktop;
}
