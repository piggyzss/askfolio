"use client";

import { GlobeIcon, LockIcon } from "./icons";
import { useT } from "@/components/layout/locale-provider";
import type { Visibility } from "@/lib/api/client";

// 小标签, 前面可带图标; 不表示状态 (状态用 StatusPill)
export function Badge({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-xs font-medium text-graphite">
      {icon}
      {children}
    </span>
  );
}

// 区块标题旁的数量: 半浅的品牌色底 (不透明, 背景纹理不会透出来) + 品牌色数字, 看得到但不抢标题; tabular-nums 让数字变化时宽度不跳
export function CountBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--color-brand)_22%,var(--color-surface))] px-2 text-xs leading-none font-medium text-brand tabular-nums">
      {children}
    </span>
  );
}

// 知识库的可见性标签
// 客户端组件 (文案要 useT()), 服务端组件里照样能直接渲染
export function VisibilityBadge({ visibility }: { visibility: Visibility }) {
  const t = useT().ui.visibility;
  return visibility === "public" ? (
    <Badge icon={<GlobeIcon />}>{t.public}</Badge>
  ) : (
    <Badge icon={<LockIcon />}>{t.private}</Badge>
  );
}

// 文件名, 文件格式这类 "代码一样的短文本"
export function Tag({ children }: { children: React.ReactNode }) {
  return <span className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-graphite">{children}</span>;
}
