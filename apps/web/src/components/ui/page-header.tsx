import { Eyebrow } from "./eyebrow";

/**
 * 页面头部：小标签 → 标题（右侧可放操作）→ 描述 → 元信息。
 * 知识库页、文档页、登录页、错误页、404 页共用；首页主视觉是单独设计的大标题，不用它。
 * children 放在元信息下面（比如文档处理失败的原因）。
 */
export function PageHeader({
  eyebrow,
  title,
  actions,
  description,
  meta,
  children,
  className = "",
}: {
  eyebrow: string;
  title: React.ReactNode;
  actions?: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={className}>
      <Eyebrow>{eyebrow}</Eyebrow>
      {/* 标题在左，操作在右；标题过长时折行，不把操作挤出去 */}
      <div className="mt-3 flex items-start justify-between gap-4">
        <h1 className="min-w-0 text-3xl leading-tight font-normal tracking-[-0.025em] break-words text-ink md:text-4xl">
          {title}
        </h1>
        {actions}
      </div>
      {description && <p className="mt-3 max-w-2xl text-base leading-relaxed text-graphite">{description}</p>}
      {meta && <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-graphite">{meta}</div>}
      {children}
    </header>
  );
}
