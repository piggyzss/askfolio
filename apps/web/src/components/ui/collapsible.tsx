"use client";

/**
 * 折叠行: 点一行展开下面的内容, 再点收起; 展开和收起都有高度过渡.
 *
 * 为什么不用原生 <details>: 它展开 / 收起是瞬间的, 能加动画的 ::details-content 现在只有 Chrome 支持高度过渡.
 * 这里用 grid 的行高从 0fr 过渡到 1fr (内容多高就展开多高, 不用量高度), 所有浏览器都能动.
 * 收着的时候内容还在页面里 (收起动画要用), 所以加 inert: 键盘 Tab 不到, 读屏也读不到.
 *
 * summary: 那一行 (整行是按钮, 悬停浅紫底, 行末的 ⌄ 展开后翻成 ⌃).
 * defaultOpen: 一开始就展开 (问答的「查找过程」: 边查边看, 用户可以手动收起).
 */

import { useId, useState } from "react";
import { ChevronDownIcon } from "./icons";

export function Collapsible({
  summary,
  children,
  defaultOpen = false,
}: {
  summary: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 px-2 py-3 text-left text-sm text-ink transition hover:bg-brand-wash focus-ring"
      >
        {summary}
        <ChevronDownIcon
          className={`size-3.5 shrink-0 text-graphite transition-transform duration-300 ${open ? "rotate-180" : ""}`}
        />
      </button>
      <div
        id={id}
        inert={!open}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </div>
  );
}
