"use client";

/**
 * 弹窗：包装浏览器原生的 <dialog>。登录、创建 / 编辑知识库、确认删除都用它。
 *
 * 原生 <dialog> 的 showModal() 自带：遮罩层、Esc 关闭、焦点锁定在弹窗内、关闭后焦点回到触发按钮。
 * 这些自己用 div 实现很容易漏（尤其焦点管理），所以不引入弹窗库，也不手写。
 *
 * 受控组件：open 由父组件决定，用户按 Esc / 点遮罩 / 点关闭按钮时调用 onClose。
 */

import { useEffect, useRef } from "react";
import { IconButton } from "./icon-button";
import { CloseIcon } from "./icons";

export function Dialog({
  open,
  onClose,
  title,
  description,
  size = "md",
  closable = true,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  // sm：确认框这种一两句话的小弹窗；md：带表单的弹窗
  size?: "sm" | "md";
  // 右上角的关闭按钮。确认弹窗不需要：它本身就有「取消」；Esc 和点遮罩照样能关
  closable?: boolean;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // 把 open 同步到原生 dialog：React 的状态是唯一来源
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      // showModal() 会把焦点放到第一个可聚焦的元素上 —— 也就是右上角的关闭按钮，React 的 autoFocus 被覆盖。
      // 所以显式聚焦标了 data-autofocus 的元素：表单里是第一个输入框，确认框里是「取消」
      // （危险操作默认停在取消上，误按回车不会删东西）
      // 没有标记的（比如登录弹窗）就聚焦弹窗面板本身：不给关闭按钮套上焦点框，Tab 一下就进入内容
      (el.querySelector<HTMLElement>("[data-autofocus]") ?? panelRef.current)?.focus();
    }
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      // 原生关闭（Esc）会触发 close 事件：通知父组件把 open 改回 false，两边状态保持一致
      onClose={onClose}
      // 点到 dialog 元素本身（而不是里面的内容）= 点到了遮罩
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-labelledby="dialog-title"
      className={`m-auto w-[calc(100%-2rem)] rounded-xl border border-line bg-surface p-0 text-graphite backdrop:bg-ink/30 ${size === "sm" ? "max-w-sm" : "max-w-md"}`}
    >
      {open && (
        <div ref={panelRef} tabIndex={-1} className="p-6 outline-none">
          <div className="flex items-start justify-between gap-4">
            <h2 id="dialog-title" className="text-xl font-medium tracking-[-0.01em] text-ink">
              {title}
            </h2>
            {closable && (
              <IconButton label="Close" onClick={onClose} className="-mt-1 -mr-2">
                <CloseIcon />
              </IconButton>
            )}
          </div>
          {description && <div className="mt-2 text-sm leading-relaxed text-graphite">{description}</div>}
          {children && <div className="mt-6">{children}</div>}
        </div>
      )}
    </dialog>
  );
}

// 弹窗底部的按钮区：右对齐，主操作在最右
export function DialogActions({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 flex justify-end gap-2">{children}</div>;
}
