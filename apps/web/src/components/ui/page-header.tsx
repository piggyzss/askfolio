import { Eyebrow } from "./eyebrow";

/**
 * 页面头部: 小标签 → 标题 (右侧可放操作) → 描述 → 元信息.
 * 知识库页, 登录页, 错误页, 404 页共用; 首页主视觉是单独设计的大标题, 不用它.
 * children 放在元信息下面 (比如文档处理失败的原因).
 * centered: 出错页, 404 这种整页提示用.
 * compact: 知识库工作区用 - 不要小标签, 标题小一号, 描述和元信息并成一行; 省下的高度让下面的面板第一屏就能完整露出来.
 */
export function PageHeader({
  eyebrow,
  title,
  actions,
  description,
  meta,
  children,
  centered = false,
  compact = false,
  className = "",
}: {
  eyebrow?: string;
  title: React.ReactNode;
  actions?: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  children?: React.ReactNode;
  centered?: boolean;
  compact?: boolean;
  className?: string;
}) {
  if (compact) {
    return (
      <header className={className}>
        <div className="flex items-start justify-between gap-4">
          <h1 className="min-w-0 text-2xl leading-tight font-normal tracking-[-0.02em] break-words text-ink md:text-3xl">
            {title}
          </h1>
          {actions}
        </div>
        {/* 描述和概况一行, 比正文小一点 (13px): 这是标题的附属信息, 不和下面工作区里的内容抢 */}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-graphite">
          {/* 简介只占一行, 最宽 20rem, 超出省略号 (以前 max-w-xl 太宽, 长简介看着像全显示出来, 挤着后面的概况); 悬停看完整的 */}
          {description && (
            <span className="max-w-xs truncate sm:max-w-sm" title={typeof description === "string" ? description : undefined}>
              {description}
            </span>
          )}
          {meta}
        </div>
        {children}
      </header>
    );
  }
  return (
    <header className={`${centered ? "text-center" : ""} ${className}`}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <div className={`mt-3 flex items-start gap-4 ${centered ? "justify-center" : "justify-between"}`}>
        <h1 className="min-w-0 text-3xl leading-tight font-normal tracking-[-0.025em] break-words text-ink md:text-4xl">
          {title}
        </h1>
        {actions}
      </div>
      {description && (
        <p className={`mt-3 max-w-2xl text-base leading-relaxed text-graphite ${centered ? "mx-auto text-balance" : ""}`}>
          {description}
        </p>
      )}
      {meta && <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-graphite">{meta}</div>}
      {children}
    </header>
  );
}
