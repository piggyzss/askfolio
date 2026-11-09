"use client";

/**
 * 小提示: 标题旁边的一个 ⓘ, 悬停或用键盘聚焦时弹出一小段说明 (比如提问区块的免费额度).
 * 纯 CSS 显示 / 隐藏 (group-hover, group-focus-within), 不需要 JS 状态.
 * 只放纯文字: 气泡在鼠标移开时就消失, 里面放链接会点不到.
 */

import { useId } from "react";
import { InfoIcon } from "./icons";

// 气泡在图标下方
export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  // 气泡默认从图标往右展开; 手机上图标离右边缘不远, 往右会伸出屏幕 (隐藏时也会撑出横向滚动条), 改成往左展开
  return (
    <span className="group/tip relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        className="grid size-6 place-items-center rounded-full text-graphite transition hover:text-brand focus-ring"
      >
        <InfoIcon />
      </button>
      <span
        role="tooltip"
        id={id}
        className={`pointer-events-none absolute -right-2 z-30 w-64 sm:right-auto sm:-left-2 top-full mt-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs leading-relaxed font-normal tracking-normal text-graphite opacity-0 shadow-composer transition-opacity duration-150 group-focus-within/tip:opacity-100 group-hover/tip:opacity-100`}
      >
        {children}
      </span>
    </span>
  );
}
