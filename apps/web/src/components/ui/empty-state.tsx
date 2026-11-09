/**
 * 空状态.
 * 只传 children 就是一句说明; 需要更完整的引导时加 icon 或 art (一张插画, 代替 icon),
 * title 和 action (一个按钮).
 */
export function EmptyState({
  icon,
  art,
  title,
  children,
  action,
  className = "",
}: {
  icon?: React.ReactNode;
  art?: React.ReactNode;
  title?: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center ${className}`}
    >
      {art && <div className="mb-5">{art}</div>}
      {icon && <span className="mb-4 grid size-11 place-items-center rounded-2xl gradient-soft text-ink">{icon}</span>}
      {title && <p className="text-sm font-medium text-ink">{title}</p>}
      {children && <p className={`max-w-sm text-sm text-balance text-graphite ${title ? "mt-1" : ""}`}>{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
