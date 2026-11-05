/**
 * 空状态：白底虚线框（虚线只用在空状态和上传拖放区）。
 * 只传 children 就是一句说明；需要更完整的引导时加 icon（品牌色圆形底）、title 和 action（一个按钮）。
 */
export function EmptyState({
  icon,
  title,
  children,
  action,
  className = "",
}: {
  icon?: React.ReactNode;
  title?: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center rounded-xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center ${className}`}
    >
      {icon && <span className="mb-4 grid size-10 place-items-center rounded-full bg-brand/8 text-brand">{icon}</span>}
      {title && <p className="text-sm font-medium text-ink">{title}</p>}
      {children && <p className={`max-w-sm text-sm text-balance text-graphite ${title ? "mt-1" : ""}`}>{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
