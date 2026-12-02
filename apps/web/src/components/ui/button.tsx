// 按钮: 几种外观 × 几种尺寸. 页面里只用这个组件, 不手写按钮的类名.
//   primary   主操作, 每个区块最多一个
//   secondary 次操作
//   danger    危险操作 (确认删除), 只出现在确认弹窗里
//   ghost        低调的操作 (页面上的 Settings 入口)
//   ghost-danger 低调的危险操作入口 (Delete, Remove key): 平时和 ghost 一样, 悬停变红
const VARIANTS = {
  primary: "border-transparent bg-primary text-on-fill hover:bg-primary/85",
  secondary: "border-line-strong bg-surface text-ink hover:bg-canvas",
  // 淡天蓝的次要按钮: 和黑色主按钮并排、又要比白色次按钮显眼的入口 (文档栏的「Add web page」, 2026-12-02)
  sky: "border-art-sky bg-art-sky/20 text-ink hover:bg-art-sky/35",
  danger: "border-transparent bg-danger text-on-fill hover:bg-danger/90",
  ghost: "border-transparent bg-transparent text-graphite hover:bg-ink/5 hover:text-ink",
  "ghost-danger": "border-transparent bg-transparent text-graphite hover:bg-danger/8 hover:text-danger",
};

// 字号也写在尺寸里 (不放在公共部分): 同一个元素上 text-sm 和 text-xs 谁生效看样式表顺序, 不看写的顺序
const SIZES = {
  // 列表行里悬停才出现的小按钮 (Learn 章节目录的 Practice)
  xs: "h-7 px-3 gap-1 text-xs",
  sm: "h-8 px-3.5 gap-1.5 text-sm",
  // 和搜索框 (h-9) 并排的按钮 (Documents 的 Upload file)
  field: "h-9 px-3.5 gap-1.5 text-sm",
  // 标签栏 / 标题栏里的灰色文字按钮 (History): 左右内边距小
  compact: "h-8 px-2 gap-1.5 text-sm",
  md: "h-10 px-5 gap-2 text-sm",
  lg: "h-11 px-5 gap-3 text-sm",
};

type ButtonVariant = keyof typeof VARIANTS;

// 想要别的内边距 / 高度就加一档尺寸, 不要在 className 里写 px-2 之类去覆盖:
// 两个同类的工具类 (px-3.5 和 px-2) 谁生效看它们在样式表里的先后, 不看 className 里的顺序, 写了也常常不生效.
// 按钮的类名. 导出它是为了让 <Link> 也能长得和按钮一样 (比如 "View" 跳转到另一页), 不用复制一份类名
export function buttonClasses(variant: ButtonVariant = "primary", size: keyof typeof SIZES = "md", className = "") {
  return `inline-flex shrink-0 items-center justify-center rounded-full whitespace-nowrap border font-medium transition focus-ring disabled:pointer-events-none disabled:opacity-50 ${SIZES[size]} ${VARIANTS[variant]} ${className}`;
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
// 灰色的下划线文字链接 / 文字按钮: 次要入口 (Learn 的 "or mix questions…", "Practice whole document", "Ask about this section")
export const mutedLinkClasses =
  "rounded-full text-graphite underline decoration-line-strong underline-offset-4 transition hover:text-ink focus-ring";

export const textLinkClasses =
  "rounded-sm font-medium text-ink underline decoration-line-strong underline-offset-4 transition hover:decoration-ink focus-ring";
