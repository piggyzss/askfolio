// 按钮：四种外观 × 两种尺寸。页面里只用这个组件，不手写按钮的类名。
//   primary   主操作：品牌色填充 + 同色系更深的 1px 边框（不靠阴影）。每个区块最多一个
//   secondary 次操作：白底 + 灰边框，悬停时底色变成页面底色
//   danger    危险操作（确认删除）：红色填充。只出现在确认弹窗里，不直接放在页面上
//   ghost     低调的操作（页面上的 Settings、Delete 入口）：无边框，悬停才有底色
const VARIANTS = {
  primary: "border-brand-deep bg-brand text-white hover:bg-brand-deep",
  secondary: "border-line-strong bg-surface text-ink hover:bg-canvas",
  danger: "border-danger bg-danger text-white hover:bg-danger/90",
  ghost: "border-transparent bg-transparent text-graphite hover:bg-ink/5 hover:text-ink",
};

const SIZES = {
  sm: "h-8 px-3 gap-1.5", // 行内操作：上传、设置、删除入口
  md: "h-10 px-4 gap-2", // 主操作、弹窗底部按钮
};

type ButtonVariant = keyof typeof VARIANTS;

// 按钮的类名。导出它是为了让 <Link> 也能长得和按钮一样（比如「View」跳转到另一页），不用复制一份类名
export function buttonClasses(variant: ButtonVariant = "primary", size: keyof typeof SIZES = "md", className = "") {
  return `inline-flex shrink-0 items-center justify-center rounded-md border text-sm font-medium transition focus-ring disabled:pointer-events-none disabled:opacity-50 ${SIZES[size]} ${VARIANTS[variant]} ${className}`;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: React.ComponentProps<"button"> & { variant?: ButtonVariant; size?: keyof typeof SIZES }) {
  return <button className={buttonClasses(variant, size, className)} {...props} />;
}
