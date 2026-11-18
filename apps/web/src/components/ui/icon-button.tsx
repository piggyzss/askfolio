// 这个文件不加 "use client": 它没有 hook, iconButtonClasses 还要给 Server Component 用 (顶栏的设置入口).
// 加了的话, 服务端 import 到的 iconButtonClasses 只是一个 "客户端引用", 调用就报错. Tooltip 自己是客户端组件, 这里照常渲染它.
import { Tooltip } from "./tooltip";

// 只有图标的按钮: 弹窗的关闭, 文档行的删除, 提问框的发送 / 停止. 必须传 label - 屏幕阅读器读的就是它,
// 悬停 (或键盘聚焦) 时也用它做提示: 全站统一的黑底提示 (Tooltip), 不用浏览器自带的 title 灰色小框.
//   tip    提示往哪边展开: "end" (默认, 按钮多在右边缘, 往左展开) / "start" / false (不要提示: 自己另有提示, 或者在屏幕最底下)
//   size   xs (size-6, 文档行里状态胶囊旁的重试) / sm (size-7) / md (size-8, 默认) / lg (size-9, 和 h-9 的输入框一样高). 不要用 className 写 size-* 覆盖 -
//          同类工具类谁生效看样式表里的先后, 写了常常不生效
//   default     灰色图标, 悬停浅底
//   danger      悬停变红 (删除)
//   brand       品牌色实心, 不能点时退成浅灰 (提问框的发送键)
//   brand-soft  淡紫底 + 品牌色图标, 比实心轻 (生成中的停止键: 不抢正在出字的回答)
//   inverse     紫色顶栏上的图标 (桌面 App)
const TONES = {
  default: "text-graphite hover:bg-ink/5 hover:text-ink",
  danger: "text-graphite hover:bg-danger/8 hover:text-danger",
  brand: "bg-brand text-on-fill hover:bg-brand/85 disabled:bg-line disabled:text-graphite/60",
  "brand-soft": "bg-brand/12 text-brand hover:bg-brand/20",
  // 放在紫色顶栏上 (桌面 App): 浅色图标, 悬停浮一层浅色
  inverse: "text-on-titlebar/80 hover:bg-on-titlebar/15 hover:text-on-titlebar",
};

type Tone = keyof typeof TONES;

const SIZES = { xs: "size-6", sm: "size-7", md: "size-8", lg: "size-9" };

export function IconButton({
  label,
  tone = "default",
  size = "md",
  tip = "end",
  className = "",
  children,
  ...props
}: React.ComponentProps<"button"> & {
  label: string;
  tone?: Tone;
  size?: keyof typeof SIZES;
  tip?: "start" | "end" | false;
}) {
  const button = (
    <button type="button" aria-label={label} className={iconButtonClasses(tone, className, size)} {...props}>
      {children}
    </button>
  );
  if (tip === false) return button;
  return (
    <Tooltip content={label} placement={tip === "start" ? "bottom-start" : "bottom-end"}>
      {button}
    </Tooltip>
  );
}

// 图标按钮的类名. 导出给 <Link> 用 (比如顶栏的设置入口), 和按钮长得一样
export function iconButtonClasses(tone: Tone = "default", className = "", size: keyof typeof SIZES = "md") {
  return `grid ${SIZES[size]} shrink-0 place-items-center rounded-full transition focus-ring ${TONES[tone]} ${className}`;
}
