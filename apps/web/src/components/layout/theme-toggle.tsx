"use client";

/**
 * 主题切换: 浅色时显示月亮 (点了变深), 深色时显示太阳 (点了变浅).
 *
 * 主题就是 <html> 上有没有 .dark, 记在 localStorage. 这个组件不存 React 状态:
 * 服务端不知道用户选了什么主题, 如果按状态渲染不同的图标, 水合时就会对不上.
 * 两个图标都渲染出来, 由 CSS (dark: 变体) 决定显示哪一个 - 首屏就是对的, 不闪.
 * 第一次打开时用哪个主题, 由 lib/theme.ts 的 THEME_SCRIPT 在页面绘制之前决定.
 */

import { IconButton } from "@/components/ui/icon-button";
import { MoonIcon, SunIcon } from "@/components/ui/icons";
import { THEME_KEY } from "@/lib/theme";
import { useT } from "./locale-provider";

/** tone: 放在紫色顶栏上 (桌面 App) 时传 "inverse" */
export function ThemeToggle({ tone }: { tone?: React.ComponentProps<typeof IconButton>["tone"] }) {
  const t = useT();
  function toggle() {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
    } catch {} // 隐私模式拿不到 localStorage: 这次照样切换, 只是不记住
  }

  return (
    <IconButton label={t.common.header.toggleTheme} onClick={toggle} tone={tone}>
      <MoonIcon className="size-4 dark:hidden" />
      <SunIcon className="hidden size-4 dark:block" />
    </IconButton>
  );
}
