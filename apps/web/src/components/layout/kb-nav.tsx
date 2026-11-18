"use client";

/**
 * 知识库页里 "换标签" 只在浏览器里发生, 不回服务器.
 *
 * 三个标签的内容 (Documents / Ask / Learn) 打开页面时服务端已经都渲染好了, 一直挂着, 不是当前标签时只是隐藏.
 * 换标签只需要改地址里的 ?tab= (刷新, 分享, 记住上次的标签都靠它) 和显示哪一块:
 * 用浏览器原生的 history.replaceState 改地址 - Next.js 会把它同步给 useSearchParams, 但不会重新跑服务端的页面.
 * (用 <Link> / router 改 searchParams 会让服务端把整页重新取一遍数据, 只为了换一块显示)
 *
 * 放在 components/layout: 标签栏 (knowledge-base) 和 Ask / Learn 里的跨标签链接都要用, feature 之间不互相导入.
 *
 *   KbNavProvider   包住知识库页的工作区, 提供 go(href)
 *   useKbNav()      拿到 go: 去知识库页的另一个标签 (可以带 ?ask= / ?quiz=). 不在工作区里时是 null
 *   KbTabLink       跨标签的链接: 普通点击只换标签; 按着 Cmd / Ctrl 点, 中键点 (新标签页打开) 照常是链接
 *   TabActive       每一块面板外面包一层, 告诉里面 "我现在是不是当前标签"
 *   useTabActive()  面板里的组件读它: 隐藏时不做只有看得见才有意义的事 (打字动画, 跟着滚动, 量输入框高度)
 */

import Link from "next/link";
import { createContext, useContext } from "react";
import { isPlainClick } from "@/components/ui/link-tabs";

const NavContext = createContext<((href: string) => void) | null>(null);
const ActiveContext = createContext(true);

/** 只改地址, 不导航: replace 不往历史里加记录 (和原来标签链接的 replace 一样) */
function go(href: string) {
  window.history.replaceState(null, "", href);
}

export function KbNavProvider({ children }: { children: React.ReactNode }) {
  return <NavContext value={go}>{children}</NavContext>;
}

export function useKbNav() {
  return useContext(NavContext);
}

export function TabActive({ active, children }: { active: boolean; children: React.ReactNode }) {
  return <ActiveContext value={active}>{children}</ActiveContext>;
}

/** 这块面板现在是不是当前标签 (不在知识库工作区里时永远是 true) */
export function useTabActive() {
  return useContext(ActiveContext);
}

/** 去知识库页另一个标签的链接 (href 用 routes.knowledgeBaseTab 生成). 在工作区里只换标签, 不回服务器 */
export function KbTabLink({ href, onClick, ...props }: React.ComponentProps<typeof Link> & { href: string }) {
  const nav = useKbNav();
  return (
    <Link
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (nav && !e.defaultPrevented && isPlainClick(e)) {
          e.preventDefault();
          nav(href);
          // 桌面 App 里滚动的是工作区 (data-scroll-root), 网页里是整个窗口
          (document.querySelector("[data-scroll-root]") ?? window).scrollTo({ top: 0 });
        }
      }}
      {...props}
    />
  );
}
