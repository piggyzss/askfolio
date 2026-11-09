/**
 * 设置项的一行: 左边标题 + 一句说明, 右边控件; 手机上上下排.
 * SaveNote: "改了就存" 的状态, 放在卡片底部 (Saving… / Saved / 错误).
 */

import type { SaveStatus } from "./auto-save";

export function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0 sm:max-w-xs">
        <p className="text-base font-medium text-ink">{title}</p>
        {description && <p className="mt-0.5 text-sm text-graphite">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SaveNote({ status }: { status: SaveStatus }) {
  if (status === "idle") return null;
  return (
    <p aria-live="polite" className={`text-xs ${typeof status === "object" ? "text-danger" : "text-graphite"}`}>
      {status === "saving" ? "Saving…" : status === "saved" ? "Saved. Applies to your next question." : status.error}
    </p>
  );
}
