"use client";

/**
 * 分段选择: 一个白底胶囊里排着几个选项, 选中的那个铺一层浅底. 几个选项里选一个, 选了立刻生效.
 * 用在文档抽屉的 Preview / Indexed, 设置页的回答语言, 长度, 回答长度上限.
 *
 * 选项多 (超过 4, 5 个) 或每个选项需要解释时, 用 RadioCards.
 * 读屏软件按单选组读 (radiogroup + radio + aria-checked).
 *
 * hint: 某个选项需要一句说明时 (文档抽屉的 Indexed), 选项文字后面带一个小 ⓘ:
 *   - 只有悬停 ⓘ 本身才弹出说明 (悬停整个选项就弹, 想点选项时会被挡)
 *   - 用键盘切到这个选项时也弹出, 否则键盘用户看不到
 *   - ⓘ 只是图标, 不是按钮: 选项本身就是按钮, 按钮里不能再套按钮. 说明用 aria-describedby 关联到选项上
 */

import { useId } from "react";
import { InfoIcon } from "./icons";
import { Tooltip } from "./tooltip";

type Option<T> = { value: T; label: React.ReactNode; hint?: string };

export function Segmented<T extends string | number | null>({
  label,
  options,
  value,
  onChange,
  size = "sm",
}: {
  /** 给读屏软件的名字 (界面上通常旁边已经有标题) */
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "xs" | "sm";
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex max-w-full gap-0.5 rounded-full border border-line bg-surface p-0.5"
    >
      {options.map((o) => (
        <OptionButton key={String(o.value)} option={o} on={o.value === value} size={size} onSelect={onChange} />
      ))}
    </div>
  );
}

function OptionButton<T extends string | number | null>({
  option,
  on,
  size,
  onSelect,
}: {
  option: Option<T>;
  on: boolean;
  size: "xs" | "sm";
  onSelect: (value: T) => void;
}) {
  const hintId = useId();
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      aria-describedby={option.hint ? hintId : undefined}
      onClick={() => onSelect(option.value)}
      className={`group/option inline-flex items-center gap-1 rounded-full transition focus-ring shrink-0 whitespace-nowrap ${size === "xs" ? "px-3 py-1 text-xs" : "px-2.5 py-1.5 text-sm sm:px-3.5"} ${
        on ? "bg-ink/[0.06] font-medium text-ink" : "text-graphite hover:text-ink"
      }`}
    >
      {option.label}
      {option.hint && (
        // 气泡挂在 ⓘ 上: 悬停图标才显示; 键盘聚焦这个选项时也显示 (group-focus-visible/option).
        // 位置: 手机上以图标为中心 (往哪边都可能放不下 256px), 桌面上从图标往右展开
        <Tooltip
          id={hintId}
          content={option.hint}
          wide
          bubbleClassName="top-full left-1/2 -translate-x-1/2 sm:-left-2 sm:translate-x-0 group-focus-visible/option:opacity-100"
        >
          <InfoIcon className="size-3.5 opacity-70 transition group-hover/tip:text-brand group-hover/tip:opacity-100" />
        </Tooltip>
      )}
    </button>
  );
}
