"use client";

/**
 * 提问框 (composer): 多行输入框 + 底部一行 (快捷键提示, 额度 ⓘ, 发送 / 停止键). 样式见规范的 "Composer".
 * 只管输入; 问题发出去之后怎么办由 AskPanel 决定 (onSubmit).
 */

import { useLayoutEffect } from "react";
import { useTabActive } from "@/components/layout/kb-nav";
import { IconButton } from "@/components/ui/icon-button";
import { ArrowUpIcon } from "@/components/ui/icons";
import { InfoTip } from "@/components/ui/info-tip";
import { composerFrameClasses } from "@/components/ui/input";
import { useLocale, useT } from "@/components/layout/locale-provider";
import { type Quota, quotaText } from "@askfolio/core/quota";

export function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  streaming,
  disabled,
  placeholder,
  quota,
  inputRef,
}: {
  value: string;
  onChange: (value: string) => void;
  /** 发出去的问题 (已去掉首尾空白, 不会是空的) */
  onSubmit: (question: string) => void;
  onStop: () => void;
  /** 正在生成: 发送键换成停止键 */
  streaming: boolean;
  /** 现在不能提问 (还没有可用的文档) */
  disabled: boolean;
  placeholder: string;
  /** 左下角 ⓘ 里的额度说明 (见 quota.ts) */
  quota?: Quota;
  /** 输入框: 外面点了建议问题后要聚焦它 */
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  // 输入框随内容长高: 先清掉高度, 再按内容的实际高度设回去; 超过 CSS 的 max-h 后改为内部滚动, 低于 min-h 时按 min-h.
  // 用 useLayoutEffect 而不是 useEffect: 在浏览器绘制之前改好高度, 不会闪一下
  // Ask 不是当前标签时整块是隐藏的 (切标签不丢状态, 见 kb-workspace.tsx): 隐藏时量不出高度 (是 0), 会把输入框压成一条缝.
  // 所以隐藏时不量, 重新显示时 (active 变回 true) 再量一次
  const active = useTabActive();
  const t = useT().ask;
  const locale = useLocale();
  useLayoutEffect(() => {
    if (active) resizeToContent(inputRef.current);
  }, [value, inputRef, active]);

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Enter 发送, Shift+Enter 换行.
    // isComposing: 用中文输入法时, 按 Enter 是在 "确认候选词", 这时绝不能把问题发出去
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = value.trim();
    if (q && !disabled && !streaming) onSubmit(q);
  }

  return (
    // 点外框任意位置都聚焦到输入区.
    // 不能提问时 (没有文档, 还在处理...) 整块是禁止光标: 一眼看出现在不能输入 (框里的 ⓘ 还是小手, 照样能看说明)
    <form
      onSubmit={submit}
      onClick={() => inputRef.current?.focus()}
      className={`rounded-2xl shadow-composer ${composerFrameClasses(!disabled)} ${disabled ? "cursor-not-allowed" : "cursor-text"}`}
    >
      <textarea
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        rows={1}
        disabled={disabled}
        placeholder={placeholder}
        maxLength={2000}
        aria-label={t.composer.label}
        // disabled:cursor-not-allowed: 禁用的输入框浏览器默认是箭头, 不会继承外框的光标
        // min-h-[4.25rem]: 至少两行高, 空着的时候也像一个能写东西的框, 不是一条线
        className="block max-h-52 min-h-[4.25rem] w-full resize-none bg-transparent px-5 pt-4 text-base leading-relaxed text-ink outline-none placeholder:text-graphite/60 disabled:cursor-not-allowed"
      />
      <div className="flex items-center justify-between gap-3 py-2.5 pr-2.5 pl-5">
        {/* 左下角: 快捷键提示 (手机上没有键盘, 隐藏) + ⓘ: 这次提问用谁的模型, 免费额度还剩多少 */}
        <span className="flex min-w-0 items-center gap-1">
          <span className="hidden truncate font-mono text-xs text-graphite/80 sm:inline">
            {t.composer.hint}
          </span>
          {quota && <InfoTip label={t.composer.quotaLabel}>{quotaText(quota, t.quota, locale)}</InfoTip>}
        </span>
        {streaming ? (
          <IconButton label={t.composer.stop} tone="brand-soft" size="lg" onClick={onStop}>
            {/* 生成中: 淡紫底 + 品牌色小方块 */}
            <span className="size-2.5 rounded-[3px] bg-current" />
          </IconButton>
        ) : (
          <IconButton
            type="submit"
            label={t.composer.send}
            tone="brand"
            disabled={!value.trim() || disabled}
            size="lg"
            // 整个提问框不能用时, 发送键也是禁止光标 (和外框一致); 只是还没输入内容时保持箭头 (全站禁用按钮的规则)
            className={disabled ? "disabled:cursor-not-allowed" : ""}
          >
            <ArrowUpIcon />
          </IconButton>
        )}
      </div>
    </form>
  );
}

/** 按内容设输入框的高度 */
function resizeToContent(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}
