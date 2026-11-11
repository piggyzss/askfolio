// 按钮: 几种外观 × 几种尺寸 (icon 是只放一个图标的圆形按钮, 比如窄屏文档抽屉里的上传). 页面里只用这个组件, 不手写按钮的类名.
//   primary   主操作, 每个区块最多一个
//   secondary 次操作
//   brand     品牌紫实心底 + 白字 / 图标, 悬停变浅: 醒目, 又不像黑色主按钮那么重 (文档侧栏的 Upload)
//   danger    危险操作 (确认删除), 只出现在确认弹窗里
//   ghost        低调的操作 (页面上的 Settings 入口)
//   ghost-danger 低调的危险操作入口 (Delete, Remove key): 平时和 ghost 一样, 悬停变红
const VARIANTS = {
  primary: "border-transparent bg-primary text-on-fill hover:bg-primary/85",
  secondary: "border-line-strong bg-surface text-ink hover:bg-canvas",
  brand: "border-transparent bg-brand text-on-fill hover:bg-brand/85",
  danger: "border-transparent bg-danger text-on-fill hover:bg-danger/90",
  ghost: "border-transparent bg-transparent text-graphite hover:bg-ink/5 hover:text-ink",
  "ghost-danger": "border-transparent bg-transparent text-graphite hover:bg-danger/8 hover:text-danger",
};

const SIZES = {
  sm: "h-8 px-3.5 gap-1.5",
  // 标题栏里成组的灰色文字按钮 (History, Documents): 左右内边距小, 两个挨着才像一组
  compact: "h-8 px-2 gap-1.5",
  md: "h-10 px-5 gap-2",
  lg: "h-11 px-5 gap-3",
  icon: "size-9",
};

type ButtonVariant = keyof typeof VARIANTS;

// 想要别的内边距 / 高度就加一档尺寸, 不要在 className 里写 px-2 之类去覆盖:
// 两个同类的工具类 (px-3.5 和 px-2) 谁生效看它们在样式表里的先后, 不看 className 里的顺序, 写了也常常不生效.
// 按钮的类名. 导出它是为了让 <Link> 也能长得和按钮一样 (比如 "View" 跳转到另一页), 不用复制一份类名
export function buttonClasses(variant: ButtonVariant = "primary", size: keyof typeof SIZES = "md", className = "") {
  return `inline-flex shrink-0 items-center justify-center rounded-full whitespace-nowrap border text-sm font-medium transition focus-ring disabled:pointer-events-none disabled:opacity-50 ${SIZES[size]} ${VARIANTS[variant]} ${className}`;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: React.ComponentProps<"button"> & { variant?: ButtonVariant; size?: keyof typeof SIZES }) {
  return <button className={buttonClasses(variant, size, className)} {...props} />;
}

// 句子里的文字链接 / 文字按钮 (Retry, Open Settings, Get a key)
export const textLinkClasses =
  "rounded-sm font-medium text-ink underline decoration-line-strong underline-offset-4 transition hover:decoration-ink focus-ring";
