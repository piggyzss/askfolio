import Link from "next/link";

/**
 * 白色内容面：圆角 + 细边框。所有「白底容器」都从这里取，不手写这串类名。
 * 需要不同的元素（ul、section）或不要内边距时（列表、带标题栏的内容区），直接用这个类名；
 * 普通的带内边距卡片用下面的 Card。
 */
export const panelClasses = "rounded-xl border border-line bg-surface";

/** 带内边距的卡片外壳。外层不是 Link / div 时（比如按钮）用它拼出同样的卡片 */
export const cardClasses = `block ${panelClasses} p-5 md:p-6`;

/**
 * 可点击卡片的悬停：边框变成半透明品牌蓝、底色铺一层很淡的蓝。不上浮、不加阴影，靠颜色告诉你「这张能点」。
 * 和上传拖放区是同一种反馈。外层要加 group，卡片里的小元素（箭头）才能跟着变色。
 */
export const interactiveCardClasses =
  "group transition-colors duration-200 hover:border-brand/50 hover:bg-brand/[0.04] focus-ring";

// 内容卡片。传 href 就是可点击的卡片（Link），否则是静态容器
export function Card({ href, className = "", children }: { href?: string; className?: string; children: React.ReactNode }) {
  return href ? (
    <Link href={href} className={`${cardClasses} ${interactiveCardClasses} ${className}`}>
      {children}
    </Link>
  ) : (
    <div className={`${cardClasses} ${className}`}>{children}</div>
  );
}

// 卡片网格：手机一列、平板两列、桌面三列。子元素是 <li>
export function CardGrid({ children }: { children: React.ReactNode }) {
  return <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</ul>;
}
