/**
 * 知识库卡片：首页「你的知识库」「公开知识库」，以及还没有知识库时的「示例想法」都用这一个组件。
 *
 *   顶部  名称 + 右上角标签（可见性 / Idea）
 *   中间  描述，最多两行，灰色
 *   底部  左：footer（真实知识库是文档数，示例想法是几个示例文件名）
 *         右：meta（日期，可选）+ 悬停时滑入的箭头
 * 没有图标块、没有分隔线 —— 元素越少，卡片越干净。
 *
 * 外壳也由组件负责，调用方只说「点了做什么」：
 *   传 href    → 链接（打开知识库）
 *   传 onClick → 按钮（示例想法：打开新建弹窗）
 * 两种外壳的尺寸、悬停效果完全一样。
 */

import { Card, cardClasses, interactiveCardClasses } from "@/components/ui/card";
import { ArrowRightIcon } from "@/components/ui/icons";

const LAYOUT = "flex h-full min-h-36 w-full flex-col text-left";

type Props = {
  title: string;
  badge: React.ReactNode;
  description?: string;
  /** 左下角的主要内容 */
  footer: React.ReactNode;
  /** 右下角的小字（日期）；悬停时左移，给箭头让位 */
  meta?: React.ReactNode;
} & ({ href: string; onClick?: never } | { onClick: () => void; href?: never });

export function KnowledgeBaseCard({ title, badge, description, footer, meta, href, onClick }: Props) {
  const content = (
    <>
      {/* 外层可能是按钮，按钮里只能放行内元素，所以这里全用 span */}
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 truncate text-base font-medium text-ink">{title}</span>
        {badge}
      </span>
      {description && <span className="mt-1.5 line-clamp-2 text-sm leading-5 text-graphite">{description}</span>}

      <span className="mt-auto flex items-end justify-between gap-3 pt-6">
        <span className="min-w-0">{footer}</span>
        {/* 静止时日期贴右边缘；悬停时日期左移让出位置，箭头从右边滑入。
            箭头用绝对定位：隐藏时不占位置，否则日期会被它推离右边缘 */}
        <span className="relative flex h-4 min-w-4 shrink-0 items-center font-mono text-xs text-graphite">
          {meta && <span className="transition duration-200 group-hover:-translate-x-6">{meta}</span>}
          <ArrowRightIcon className="absolute right-0 size-4 -translate-x-1 text-brand opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
        </span>
      </span>
    </>
  );

  return href ? (
    <Card href={href} className={LAYOUT}>
      {content}
    </Card>
  ) : (
    <button type="button" onClick={onClick} className={`${cardClasses} ${interactiveCardClasses} ${LAYOUT}`}>
      {content}
    </button>
  );
}
