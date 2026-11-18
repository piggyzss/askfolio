/**
 * 记住窗口的大小和位置: 关掉时存进 userData 目录的 window-state.json, 下次打开按它摆.
 * 读不到 (第一次打开, 文件坏了) 就用默认大小, 居中.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { app, type BrowserWindow, screen } from "electron";

export type WindowState = { width: number; height: number; x?: number; y?: number; maximized?: boolean };

const DEFAULT: WindowState = { width: 1280, height: 860 };
const file = () => join(app.getPath("userData"), "window-state.json");

export function loadWindowState(): WindowState {
  try {
    const saved = JSON.parse(readFileSync(file(), "utf8")) as WindowState;
    // 上次的位置可能在已经拔掉的显示器上: 不在任何一块屏幕里就不用它的位置
    const visible =
      saved.x === undefined ||
      saved.y === undefined ||
      screen.getAllDisplays().some(({ workArea: a }) => saved.x! >= a.x && saved.y! >= a.y && saved.x! < a.x + a.width && saved.y! < a.y + a.height);
    return visible ? saved : { width: saved.width, height: saved.height };
  } catch {
    return DEFAULT;
  }
}

export function saveWindowState(win: BrowserWindow): void {
  const maximized = win.isMaximized();
  const bounds = win.getNormalBounds(); // 最大化时也存还原后的大小
  try {
    writeFileSync(file(), JSON.stringify({ ...bounds, maximized } satisfies WindowState));
  } catch {
    // 存不了 (磁盘满, 没权限) 就下次用默认的, 不影响关窗口
  }
}
