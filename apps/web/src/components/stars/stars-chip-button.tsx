"use client";

/** 顶栏的星星胶囊 (components/layout/stars-chip.tsx 在服务端决定显不显示、写什么): 点了打开星星弹窗 */

import { useStarsDialog } from "./stars-dialog";

export function StarsChipButton({ label, className, children }: { label: string; className: string; children: React.ReactNode }) {
  const open = useStarsDialog();
  return (
    <button type="button" aria-label={label} onClick={() => open()} className={className}>
      {children}
    </button>
  );
}

/** 设置页星星卡上的「怎么花、怎么多拿」: 打开同一个星星弹窗 */
export function StarsDetailsButton({ children }: { children: React.ReactNode }) {
  const open = useStarsDialog();
  return (
    <button type="button" onClick={() => open()} className="mt-3 text-sm text-brand transition hover:underline focus-ring">
      {children}
    </button>
  );
}
