"use client";

/**
 * 页面级的标签页. 两部分:
 *   LinkTabs  一排链接; 当前这一项下面一条品牌色细线, 整排下面一条浅灰底线
 *   TabPanel  当前标签的内容; 换标签时淡入
 *
 * 用链接而不是按钮: 当前是哪个标签记在地址里 (比如 /settings?tab=answers) -
 * 刷新, 分享, 浏览器的后退都停在同一个标签; 默认由服务端按标签只渲染那一块.
 * replace: 切标签不往历史里堆记录, 后退直接回到上一页. scroll={false}: 切标签不跳回顶部.
 * navigate: 各标签的内容已经都在页面上 (知识库页) 时传进来 - 普通点击只交给它改地址, 不让 Next 回服务器重新渲染;
 * 按着 Cmd / Ctrl 点 (新标签页打开) 照常是链接.
 *
 * 那条细线是一整个元素, 换标签时滑过去 (位置和宽度用 transition), 不是每个标签各画一条.
 * 点下去就开始滑, 不等服务端把新的一页渲染回来 (那要一个来回); 地址真的变了以后, 以地址为准.
 *
 * 和 Segmented 的区别: Segmented 是 "选一个值" (表单控件), 这里是 "去另一块内容" (导航).
 */

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";

/** 带修饰键或中键的点击: 用户想在新标签页 / 新窗口打开, 不拦 */
export function isPlainClick(e: React.MouseEvent) {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

type Tab = {
  id: string;
  /** 一般是文字; 也可以带点别的 (比如知识库页 Documents 旁边表示 "还在处理" 的小点) */
  label: React.ReactNode;
  href: string;
};

export function LinkTabs({
  label,
  tabs,
  current,
  navigate,
}: {
  label: string;
  tabs: Tab[];
  current: string;
  navigate?: (href: string) => void;
}) {
  // 点下去的那一项: 先于地址变化, 让细线立刻开始滑. 地址 (current) 变了就跟上它
  const [clicked, setClicked] = useState(current);
  const [seen, setSeen] = useState(current);
  if (current !== seen) {
    setSeen(current);
    setClicked(current);
  }

  const refs = useRef(new Map<string, HTMLAnchorElement>());
  const [bar, setBar] = useState<{ left: number; width: number } | null>(null);
  // 第一次量完之前不加 transition: 不然打开页面时细线会从最左边滑进来
  const [animate, setAnimate] = useState(false);

  // 在浏览器绘制之前量好位置, 细线不会先闪在旧位置
  useLayoutEffect(() => {
    const el = refs.current.get(clicked);
    if (!el) return;
    setBar({ left: el.offsetLeft, width: el.offsetWidth });
    const id = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(id);
  }, [clicked]);

  return (
    // 不加横向滚动 (overflow-x-auto): 标签都很短, 手机上也放得下; 滚动容器还会裁掉伸出标签的东西 (下划线, 小点)
    <nav aria-label={label} className="relative flex gap-6 border-b border-line">
      {tabs.map((t) => {
        const on = t.id === clicked;
        return (
          <Link
            key={t.id}
            ref={(el) => {
              if (el) refs.current.set(t.id, el);
              else refs.current.delete(t.id);
            }}
            href={t.href}
            replace
            scroll={false}
            onClick={(e) => {
              setClicked(t.id);
              if (navigate && isPlainClick(e)) {
                e.preventDefault();
                navigate(t.href);
              }
            }}
            aria-current={t.id === current ? "page" : undefined}
            className={`shrink-0 pb-3 text-sm whitespace-nowrap transition-colors focus-ring ${
              on ? "font-medium text-ink" : "text-graphite hover:text-ink"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
      {bar && (
        <span
          aria-hidden="true"
          style={{ transform: `translateX(${bar.left}px)`, width: bar.width }}
          className={`absolute bottom-0 left-0 h-0.5 rounded-full bg-brand ${
            animate ? "transition-[transform,width] duration-300 ease-out" : ""
          }`}
        />
      )}
    </nav>
  );
}

/** 当前标签的内容. id 变了 (换了标签) 就重新挂载, 播一次淡入 */
export function TabPanel({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <div key={id} className="flex flex-1 flex-col animate-tab-in">
      {children}
    </div>
  );
}
