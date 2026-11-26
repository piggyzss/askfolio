/**
 * 桌面端的主进程: 一个窗口, 里面加载 Askfolio 的网页 (设计见 docs/ideas/platform/multi-platform.md).
 *
 * 窗口里就是网页本身; 网页从 User-Agent 里的 "AskfolioDesktop/版本 (平台)" 认出自己在桌面 App 里,
 * 换成桌面布局 (左侧知识库列表 + 工作区, 见 apps/web/src/components/layout/desktop-chrome.tsx).
 * 这里只管网页做不到的事:
 *   - 只开一个实例 (再打开一次就把已有的窗口拿到前面)
 *   - 记住窗口大小和位置 (window-state.ts)
 *   - 站外链接在系统浏览器里打开, 不在窗口里跳走
 *   - GitHub / Google 登录在系统浏览器里完成, 再交回窗口 (sign-in.ts)
 *
 * 安全: 窗口开 contextIsolation + sandbox, 关 nodeIntegration; 网页只能通过 preload 暴露的桥调用桌面功能,
 * 而且主进程只接受我们自己的网页发来的请求 (isAppUrl).
 */

import { join } from "node:path";
import { app, BrowserWindow, ipcMain, nativeTheme, shell } from "electron";
import { APP_URL, isAppUrl } from "./config";
import { type Provider, signInInBrowser } from "./sign-in";
import { loadWindowState, saveWindowState } from "./window-state";

let main: BrowserWindow | null = null;

// 告诉网页 "我是桌面 App, 在哪个系统上" (网页按它选布局; Mac 上要给左上角的红绿灯留位置)
const PLATFORM = process.platform === "darwin" ? "mac" : process.platform === "win32" ? "windows" : "linux";
app.userAgentFallback = `${app.userAgentFallback} AskfolioDesktop/${app.getVersion()} (${PLATFORM})`;

// 和网页的页面底色一致 (globals.css 的 canvas): 窗口出现到网页画出来之间不闪白
const CANVAS = { light: "#F5F4F1", dark: "#131218" };

/** 网页的窗口 (主窗口, 以及网页用 target=_blank 开的新窗口) 都用这套设置 */
const webPreferences = {
  preload: join(__dirname, "preload.js"),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
};

/** 站外的地址交给系统浏览器 (只认 http / https / mailto, 其他协议一律不开) */
function openOutside(url: string): void {
  if (/^(https?|mailto):/i.test(url)) void shell.openExternal(url);
}

function guard(win: BrowserWindow): void {
  // 网页里 target=_blank 的链接: 自己的页面 (比如 "在新标签页打开文档") 开一个新窗口, 站外的交给系统浏览器
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) return { action: "allow", overrideBrowserWindowOptions: { webPreferences } };
    openOutside(url);
    return { action: "deny" };
  });
  // 在窗口里点了站外链接 (包括万一走到了 GitHub / Google 的授权页): 不跳走, 交给系统浏览器
  win.webContents.on("will-navigate", (event, url) => {
    if (isAppUrl(url)) return;
    event.preventDefault();
    openOutside(url);
  });
}

function createWindow(): BrowserWindow {
  const state = loadWindowState();
  const win = new BrowserWindow({
    ...state,
    minWidth: 400,
    minHeight: 560,
    title: "Askfolio",
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? CANVAS.dark : CANVAS.light,
    // Mac: 不要系统的标题栏, 红绿灯放进网页自己的标题栏 (48px 高) 里, 垂直居中.
    // Windows / Linux 先用系统标题栏 (自绘要跟着深浅色换按钮颜色, 以后再做)
    ...(process.platform === "darwin" ? { titleBarStyle: "hiddenInset" as const, trafficLightPosition: { x: 18, y: 17 } } : {}),
    webPreferences,
  });
  if (state.maximized) win.maximize();
  guard(win);
  win.once("ready-to-show", () => win.show());
  win.on("close", () => saveWindowState(win));
  win.on("closed", () => {
    if (main === win) main = null;
  });
  void win.loadURL(APP_URL.toString());
  return win;
}

/** 把窗口拿到最前面 (登录完成时, 再次打开 App 时) */
function focus(win: BrowserWindow): void {
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  if (process.platform === "darwin") app.focus({ steal: true });
}

// 网页点了 GitHub / Google: 系统浏览器里登录, 拿到登录码后在发起登录的那个窗口里打开 exchange (带上 verifier)
ipcMain.handle("askfolio:sign-in", async (event, provider: unknown, redirectTo: unknown) => {
  // 只接受我们自己的网页发来的请求, 参数也要合规矩 (网页那边的代码可能被改)
  if (!isAppUrl(event.senderFrame?.url ?? "")) return;
  if ((provider !== "github" && provider !== "google") || typeof redirectTo !== "string") return;
  const result = await signInInBrowser(provider as Provider);
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!result || !win) return;
  const exchange = new URL("/desktop/exchange", APP_URL);
  // next 只能是站内地址: 网页服务端还会再检查一次 (safeRedirect)
  exchange.search = new URLSearchParams({ ...result, next: redirectTo.startsWith("/") ? redirectTo : "/" }).toString();
  await win.loadURL(exchange.toString());
  focus(win);
});

// 只开一个实例: 第二次打开时把已有的窗口拿到前面, 自己退出
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (main) focus(main);
  });
  app.whenReady().then(() => {
    main = createWindow();
    // macOS: 关掉窗口后 App 还在 Dock 里, 点图标重新开一个窗口
    app.on("activate", () => {
      if (!main) main = createWindow();
    });
  });
  // Windows / Linux: 关掉最后一个窗口就退出; macOS 习惯是留在 Dock 里
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
