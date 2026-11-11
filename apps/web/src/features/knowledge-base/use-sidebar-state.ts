"use client";

/**
 * 文档侧栏的收起状态 (KbWorkspace 用): 收起 / 展开, 记住上次的选择, 动画期间的标记, 快捷键.
 *   folded  现在是不是收起的 (空知识库永远是展开的)
 *   moving  正在播收起 / 展开的动画 (这段时间侧栏要裁掉滑出去的内容)
 *   toggle  收起 (true) / 展开 (false), 同时写 cookie, 下次打开页面服务端就按它渲染
 */

import { useEffect, useRef, useState } from "react";
import { SIDEBAR_COOKIE } from "@/lib/sidebar-cookie";

// 和侧栏宽度的 duration-300 一致: 动画期间才裁掉侧栏外面的部分 (平时不裁, 引导气泡要伸出去).
// 用定时器而不是 transitionend: 系统开了 "减少动态效果" 时全站 transition 被关掉 (globals.css), 它不会触发
const MOTION_MS = 300;

export function useSidebarState(initialCollapsed: boolean, empty: boolean) {
  // 空知识库不收起 (整块是拖放区, 上传是第一件事).
  const [collapsed, setCollapsed] = useState(initialCollapsed && !empty);
  // 服务端把 cookie 改成了展开 (空知识库传第一个文件时, 见 documents/actions.ts): 跟着展开.
  // 刷新后组件不一定重新挂载, useState 不会再读新的 initialCollapsed, 所以在渲染时比较一下 (React 推荐的 "根据 props 调整 state" 写法)
  const [seenInitial, setSeenInitial] = useState(initialCollapsed);
  if (seenInitial !== initialCollapsed) {
    setSeenInitial(initialCollapsed);
    if (!initialCollapsed) setCollapsed(false);
  }
  const [moving, setMoving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const folded = collapsed && !empty;

  function toggle(next: boolean) {
    setCollapsed(next);
    setMoving(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMoving(false), MOTION_MS);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  }

  // 快捷键 ⌘B (Windows / Linux 是 Ctrl+B) 收起 / 展开, 和开关的提示里写的一样.
  // 只在宽屏 (有侧栏) 而且不是空知识库时生效; 用 ref 拿最新的状态, 监听只挂一次
  const foldedRef = useRef(folded);
  foldedRef.current = folded;
  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;
  useEffect(() => {
    if (empty) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "b") return;
      if (!window.matchMedia("(min-width: 1024px)").matches) return;
      e.preventDefault();
      toggleRef.current(!foldedRef.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [empty]);

  return { folded, moving, toggle };
}
