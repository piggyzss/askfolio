/**
 * 内容面. 所有内容容器都从这里取, 不手写这串类名.
 * 需要不同的元素 (ul, section) 或不要内边距时 (列表, 带标题栏的内容区), 直接用这个类名;
 * 普通的带内边距卡片用下面的 Card.
 */
export const panelClasses = "rounded-2xl border border-line bg-surface shadow-card";

// 带内边距的内容卡片 (静态容器). 可点击的知识库卡片外壳在 features/knowledge-base/components/card.tsx 里, 它是半透明的
export function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`${panelClasses} p-5 md:p-6 ${className}`}>{children}</div>;
}

// 卡片网格, 子元素是 <li>
export function CardGrid({ children }: { children: React.ReactNode }) {
  return <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</ul>;
}
