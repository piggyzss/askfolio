/**
 * 状态胶囊: 浅底 + 同色细边框 + 前面一个小圆点 (或者传 mark 换成别的小图标).
 * 只管样子; 颜色由使用方传 className (文字色 + 底 + 边框), 比如文档状态 (documents 的 StatusPill)、
 * 一节的掌握程度 (learn 的 StatePill). 不表示状态的中性小标签用 Badge.
 */

export function Pill({ className, mark, pulse = false, children }: { className: string; mark?: React.ReactNode; pulse?: boolean; children: React.ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${className}`}>
      {mark ?? <span className={`size-1.5 rounded-full bg-current ${pulse ? "animate-pulse" : ""}`} />}
      {children}
    </span>
  );
}
