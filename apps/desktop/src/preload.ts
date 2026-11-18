/**
 * 网页和桌面 App 之间的桥: 在网页里暴露 window.askfolioDesktop (网页那边的类型见 apps/web/src/lib/desktop.ts).
 *
 * 窗口开了 contextIsolation + sandbox: 网页碰不到 Node 和 Electron, 只能调用这里暴露的这几个函数.
 * 每个函数只是把请求转给主进程 (ipcRenderer.invoke), 真正做事和检查参数都在主进程 (main.ts).
 */

import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("askfolioDesktop", {
  /** GitHub / Google: 在系统浏览器里登录, 登录完这个窗口自动登录并打开 redirectTo */
  signIn: (provider: "github" | "google", redirectTo: string): Promise<void> =>
    ipcRenderer.invoke("askfolio:sign-in", provider, redirectTo),
});
