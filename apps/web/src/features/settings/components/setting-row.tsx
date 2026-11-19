/**
 * 设置项的一行: 左边标题 + 一句说明, 右边控件; 手机上上下排.
 * SaveNote: "改了就存" 的状态, 放在卡片底部 (Saving… / Saved / 错误).
 */

import type { SaveStatus } from "../hooks/auto-save";
import { useT } from "@/components/layout/locale-provider";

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

// 播报区域一直挂着, 只换里面的字: 屏幕阅读器只播报 "已经在页面上的" live 区域里的变化,
// 和文字一起新出现的区域, 第一句常常读不出来.
// 放在设置卡片 (space-y-6) 的最后: 没有字时用 -mt-6 收回上一行留出的间距, 看起来和不渲染一样.
// 用了 useT(), 只在客户端组件里渲染 (改了就存的控件都是客户端组件)
// saved: 存好后的那句话; 默认是 "已保存, 下一次提问生效" (回答 / 参数), 个人资料传自己的
export function SaveNote({ status, saved }: { status: SaveStatus; saved?: string }) {
  const t = useT().settings;
  return (
    <p aria-live="polite" className={`text-xs empty:-mt-6 ${typeof status === "object" ? "text-danger" : "text-graphite"}`}>
      {status === "idle"
        ? null
        : status === "saving"
          ? t.saving
          : status === "saved"
            ? (saved ?? t.saved)
            : status.error}
    </p>
  );
}
