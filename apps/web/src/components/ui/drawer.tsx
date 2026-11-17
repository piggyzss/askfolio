"use client";

/**
 * 抽屉: 从右侧滑出的面板, 用来在不离开当前页的情况下看一样东西的详情 (比如文档).
 * 和 Dialog 一样包装原生 <dialog> (遮罩, Esc, 焦点锁定), 共用 use-native-dialog.ts.
 *
 * 和 Dialog 的分工: Dialog 是 "做一件事" (填表, 确认), 内容短; Drawer 是 "看", 内容可能很长,
 * 所以头部固定, 只有内容区滚动.
 *
 * 受控组件: open 由父组件决定, 用户按 Esc / 点遮罩 / 点关闭按钮时调用 onClose.
 *
 * 头部只有两行: 标题 + 一行元信息 (meta). 所有抽屉都是这个样子, 补充信息都放进 meta.
 * 可选: actions (头部右边、关闭按钮前的小按钮, 如上一个 / 下一个), footer (底部固定的一条操作栏).
 */

import { IconButton } from "./icon-button";
import { CloseIcon } from "./icons";
import { useT } from "@/components/layout/locale-provider";
import { BACKDROP_MOTION, useNativeDialog } from "./use-native-dialog";

const PANEL =
  "fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-line bg-surface p-0 text-graphite shadow-composer " +
  "sm:m-3 sm:h-[calc(100dvh-1.5rem)] sm:w-[min(44rem,calc(100%-1.5rem))] sm:rounded-3xl sm:border";

const MOTION =
  "translate-x-[calc(100%+1rem)] open:translate-x-0 starting:open:translate-x-[calc(100%+1rem)] " +
  "transition-[translate,overlay,display] transition-discrete duration-300 ease-out";

export function Drawer({
  open,
  onClose,
  title,
  meta,
  actions,
  footer,
  footerClassName = "",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  /** 底部操作栏的额外类名 (比如只在手机上显示: md:hidden) */
  footerClassName?: string;
  children?: React.ReactNode;
}) {
  const { dialogProps, panelRef, titleId, session } = useNativeDialog(open, onClose);
  const t = useT().ui;

  return (
    <dialog {...dialogProps} className={`${PANEL} ${MOTION} ${BACKDROP_MOTION}`}>
      {session > 0 && (
        <div key={session} ref={panelRef} tabIndex={-1} className="flex h-full flex-col outline-none">
          <header className="flex items-start gap-3 border-b border-line px-5 py-4 md:px-6">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="truncate text-xl font-medium tracking-[-0.01em] text-ink">
                {title}
              </h2>
              {meta && <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-graphite">{meta}</div>}
            </div>
            {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
            <IconButton label={t.close} onClick={onClose} className="-mr-1.5">
              <CloseIcon />
            </IconButton>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          {footer && <footer className={`flex items-center gap-3 border-t border-line px-5 py-3 md:px-6 ${footerClassName}`}>{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
