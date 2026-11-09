// 只有图标的按钮: 弹窗的关闭, 文档行的删除. 必须传 label - 屏幕阅读器读的就是它
export function IconButton({
  label,
  tone = "default",
  className = "",
  children,
  ...props
}: React.ComponentProps<"button"> & { label: string; tone?: "default" | "danger" }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={iconButtonClasses(tone, className)}
      {...props}
    >
      {children}
    </button>
  );
}

// 图标按钮的类名. 导出给 <Link> 用 (比如顶栏的设置入口), 和按钮长得一样
export function iconButtonClasses(tone: "default" | "danger" = "default", className = "") {
  const toneClass = tone === "danger" ? "hover:bg-danger/8 hover:text-danger" : "hover:bg-ink/5 hover:text-ink";
  return `grid size-8 shrink-0 place-items-center rounded-full text-graphite transition focus-ring ${toneClass} ${className}`;
}
