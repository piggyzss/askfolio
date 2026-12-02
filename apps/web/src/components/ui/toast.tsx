"use client";

/**
 * 弹出通知: 右上角的小窗, 几秒后自动消失, 不占版面, 不挤动布局.
 * 用于 "需要让用户知道, 但不值得在页面上留一块位置" 的结果: 上传失败, 文件重复, 今天的免费轮次用完了...
 *
 * 四种 tone: error 红 · success 绿 · info 蓝 · warning 黄 (颜色是 notice-* 四个 token).
 * 样子: 整块铺一层这个颜色的浅底 + 同色描边, 左边一个实心色圆, 里面的符号四种各不相同 (✕ ! i ✓),
 * 不看颜色也分得清.
 *
 * 不做全局的 Toast 管理器: 每处用到的地方自己持有状态就够了.
 * id 变化时 (同一条提示再出现一次) 重新显示, 重新计时.
 */

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconButton } from "./icon-button";
import { CloseIcon } from "./icons";
import { useT } from "@/components/layout/locale-provider";

export type ToastTone = "error" | "success" | "info" | "warning";

// 实心圆里的符号 (只画符号本身: 圆已经是底了, 再用带圆圈的图标会叠成两层); 四种各不相同
const GLYPH: Record<ToastTone, string> = {
  error: "M8 8l8 8M16 8l-8 8",
  warning: "M12 6.5v7M12 17.5v.01",
  info: "M12 10.5v7M12 6.5v.01",
  success: "M6 12.5l4 4 8-9",
};

// 每种 tone 的样子 (Tailwind 要看到完整的类名, 不能拼):
//   glyph  实心圆里符号的颜色: 黄底上白字看不清, 警告用深色
//   alert  出错和警告用 role="alert" (读屏马上读), 其他用 status (不打断用户)
const COLOR: Record<ToastTone, { solid: string; wash: string; border: string; glyph: string; alert: boolean }> = {
  error: {
    solid: "bg-notice-error",
    wash: "bg-[color-mix(in_srgb,var(--color-notice-error)_10%,var(--color-surface))]",
    border: "border-notice-error/35",
    glyph: "text-on-fill",
    alert: true,
  },
  success: {
    solid: "bg-notice-success",
    wash: "bg-[color-mix(in_srgb,var(--color-notice-success)_10%,var(--color-surface))]",
    border: "border-notice-success/35",
    glyph: "text-on-fill",
    alert: false,
  },
  info: {
    solid: "bg-notice-info",
    wash: "bg-[color-mix(in_srgb,var(--color-notice-info)_10%,var(--color-surface))]",
    border: "border-notice-info/35",
    glyph: "text-on-fill",
    alert: false,
  },
  warning: {
    solid: "bg-notice-warning",
    wash: "bg-[color-mix(in_srgb,var(--color-notice-warning)_12%,var(--color-surface))]",
    border: "border-notice-warning/45",
    glyph: "text-art-ink",
    alert: true,
  },
};

const PLACE =
  "fixed inset-x-4 top-16 z-50 ml-auto flex max-w-sm animate-toast-in items-start gap-3 rounded-2xl py-3 pr-2 pl-3 text-sm md:inset-x-auto md:top-20 md:right-6 md:w-96";

export function Toast({
  id,
  message,
  tone = "info",
  duration = 5000,
  action,
}: {
  id?: number;
  message?: string | null;
  tone?: ToastTone;
  duration?: number;
  /** 句子后面一个链接 (比如额度用完时的「升级 Pro」) */
  action?: { label: string; href: string } | null;
}) {
  const t = useT().ui;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!message) return;
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), duration);
    return () => clearTimeout(timer);
  }, [id, message, duration]);

  if (!message || !visible) return null;
  const c = COLOR[tone];
  return (
    <div role={c.alert ? "alert" : "status"} className={`${PLACE} border ${c.wash} ${c.border} text-ink shadow-composer`}>
      <span className={`grid size-6 shrink-0 place-items-center rounded-full ${c.glyph} ${c.solid}`}>
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={GLYPH[tone]} />
        </svg>
      </span>
      <p className="min-w-0 flex-1 self-center leading-relaxed">
        {message}
        {action && (
          <>
            {" "}
            <Link href={action.href} className="font-medium text-ink underline underline-offset-2 hover:text-brand focus-ring">
              {action.label}
            </Link>
          </>
        )}
      </p>
      <IconButton
        label={t.dismiss}
        onClick={() => setVisible(false)}
        size="sm"
        tip={false}
        className="-my-0.5"
      >
        <CloseIcon className="size-3.5" />
      </IconButton>
    </div>
  );
}
