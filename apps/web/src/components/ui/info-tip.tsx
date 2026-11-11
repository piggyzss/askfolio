"use client";

/**
 * 小提示: 标题旁边的一个 ⓘ, 悬停或用键盘聚焦时弹出一小段说明 (比如提问区块的免费额度).
 * 气泡用公共的 Tooltip (显示规则, 样子都在那里).
 */

import { InfoIcon } from "./icons";
import { Tooltip } from "./tooltip";

// 气泡在图标下方
export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  // 气泡默认从图标往右展开; 手机上图标离右边缘不远, 往右会伸出屏幕 (隐藏时也会撑出横向滚动条), 改成往左展开
  return (
    <Tooltip content={children} wide bubbleClassName="top-full -right-2 sm:right-auto sm:-left-2">
      {(id) => (
        <button
          type="button"
          aria-label={label}
          aria-describedby={id}
          className="grid size-6 place-items-center rounded-full text-graphite transition hover:text-brand focus-ring"
        >
          <InfoIcon />
        </button>
      )}
    </Tooltip>
  );
}
