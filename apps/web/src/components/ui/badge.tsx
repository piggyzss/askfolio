import { GlobeIcon, LockIcon } from "./icons";
import type { Visibility } from "@/lib/api/client";

// 小胶囊标签：中性色，前面可带图标。和 StatusPill 同一套形状（rounded-full + 细边框），但不表示状态。
// mono：等宽常规字重，用于数字（区块标题旁的数量）
export function Badge({ icon, mono = false, children }: { icon?: React.ReactNode; mono?: boolean; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-xs text-graphite ${
        mono ? "font-mono font-normal" : "font-medium"
      }`}
    >
      {icon}
      {children}
    </span>
  );
}

// 知识库的可见性标签。私有用锁、公开用地球 —— 图标比文字更快被认出来
export function VisibilityBadge({ visibility }: { visibility: Visibility }) {
  return visibility === "public" ? (
    <Badge icon={<GlobeIcon />}>Public</Badge>
  ) : (
    <Badge icon={<LockIcon />}>Private</Badge>
  );
}

// 等宽方角小标签：文件名、文件格式这类「代码一样的短文本」。和圆角胶囊 Badge 区分开
export function Tag({ children }: { children: React.ReactNode }) {
  return <span className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-graphite">{children}</span>;
}
