"use client";

/**
 * 弹窗: 包装浏览器原生的 <dialog>. 登录, 创建 / 编辑知识库, 确认删除都用它.
 * 打开, 关闭, 焦点的行为和抽屉 (Drawer) 共用, 见 use-native-dialog.ts.
 *
 * 受控组件: open 由父组件决定, 用户按 Esc / 点遮罩 / 点关闭按钮时调用 onClose.
 *
 * 头部可以传 art (插画) 或 icon (小图标块), 都不传就是普通弹窗.
 * bare: 不要标题区和内边距, 内容自己排满整块面板 (星星弹窗这种两栏的); 标题只给读屏软件念.
 */

import { IconButton } from "./icon-button";
import { CloseIcon } from "./icons";
import { useT } from "@/components/layout/locale-provider";
import { BACKDROP_MOTION, useNativeDialog } from "./use-native-dialog";
import { SparkleMark } from "@/components/illustrations/scenes";

const ICON_TONES = {
  soft: "bg-linear-135 from-art-butter via-art-peach to-art-lilac text-art-ink",
  danger: "bg-[color-mix(in_srgb,var(--color-danger)_12%,var(--color-surface))] text-danger",
} as const;

const PANEL = "m-auto w-[calc(100%-2rem)] overflow-hidden rounded-3xl border border-line bg-surface p-0 text-graphite";

const MOTION =
  "scale-95 translate-y-3 opacity-0 open:scale-100 open:translate-y-0 open:opacity-100 " +
  "starting:open:scale-95 starting:open:translate-y-3 starting:open:opacity-0 " +
  "transition-[opacity,scale,translate,overlay,display] transition-discrete duration-200 ease-out";

export function Dialog({
  open,
  onClose,
  title,
  description,
  size = "md",
  closable = true,
  art,
  icon,
  iconTone = "soft",
  bare = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  /** lg: 顶栏搜索这种要放一列结果的; xl: 两栏的宽弹窗 (星星) */
  size?: "sm" | "md" | "lg" | "xl";
  bare?: boolean;
  // 关闭按钮. 确认弹窗不需要: 它本身就有 "取消"; Esc 和点遮罩照样能关
  closable?: boolean;
  art?: React.ReactNode;
  icon?: React.ReactNode;
  iconTone?: keyof typeof ICON_TONES;
  children?: React.ReactNode;
}) {
  const { dialogProps, panelRef, titleId, session } = useNativeDialog(open, onClose);
  const t = useT().ui;
  const hero = Boolean(art || icon);

  return (
    <dialog {...dialogProps} className={`${PANEL} ${MOTION} ${BACKDROP_MOTION} ${size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-xl" : size === "xl" ? "max-w-3xl" : "max-w-md"}`}>
      {session > 0 && (
        <div key={session} ref={panelRef} tabIndex={-1} className={`relative outline-none ${bare ? "" : "p-6 md:p-7"}`}>
          {closable && (
            // 定位放在外层: 按钮外面包着提示 (Tooltip), absolute 写在按钮上会相对提示的外层定位
            <div className="absolute top-4 right-4 z-10">
              <IconButton label={t.close} onClick={onClose}>
                <CloseIcon />
              </IconButton>
            </div>
          )}
          {bare ? (
            <>
              <h2 id={titleId} className="sr-only">
                {title}
              </h2>
              {children}
            </>
          ) : (
            <>
            {hero && (
              <>
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-16 h-48 aura opacity-60" />
                {art && <div className="relative flex justify-center">{art}</div>}
                {icon && (
                  <div className="relative mx-auto w-fit pt-1">
                    <span
                      className={`grid size-12 animate-wiggle place-items-center rounded-2xl border border-line shadow-card [&_svg]:size-5 ${ICON_TONES[iconTone]}`}
                    >
                      {icon}
                    </span>
                    <SparkleMark color="butter" className="absolute -top-1 -right-3 w-3.5" />
                    <SparkleMark color={iconTone === "danger" ? "peach" : "sky"} className="absolute -bottom-1 -left-3 w-2.5" />
                  </div>
                )}
              </>
            )}
            <h2
              id={titleId}
              className={`relative text-xl font-medium tracking-[-0.01em] text-ink ${hero ? "mt-4 text-center" : closable ? "pr-8" : ""}`}
            >
              {title}
            </h2>
            {description && (
              <div className={`relative mt-2 text-sm leading-relaxed text-graphite ${hero ? "text-center text-balance" : ""}`}>
                {description}
              </div>
            )}
            {children && <div className="relative mt-6">{children}</div>}
            </>
          )}
        </div>
      )}
    </dialog>
  );
}

// 弹窗底部的按钮区, 主操作在最后. stretch: 按钮等宽铺满
export function DialogActions({ stretch = false, children }: { stretch?: boolean; children: React.ReactNode }) {
  return <div className={`mt-6 gap-2 ${stretch ? "grid grid-cols-2" : "flex justify-end"}`}>{children}</div>;
}
