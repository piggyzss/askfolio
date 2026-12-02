"use client";

// 首页的知识库卡片网格. "你的知识库" 和 "公开知识库" 共用.
// 客户端组件: 筛选 / 搜索 (browser.tsx) 本来就在浏览器里渲染它; 首页的 "公开知识库" 也直接用 (items 是普通数据, 能从服务端传过来)

import { useLocale, useT } from "@/components/layout/locale-provider";
import { CardGrid } from "@/components/ui/card";
import type { KnowledgeBase } from "@/lib/api/client";
import { formatDate } from "@askfolio/core/format";
import { routes } from "@/lib/routes";
import { KnowledgeBaseCard } from "@/components/cards/library-card";

/**
 * stagger: 卡片依次进场 (首页筛选切换时), 一张接一张错开 45ms, 最多错开 8 张.
 * cards: 页面已经做好的卡片 (知识库 id → 卡片), 有的就用它 (首页用带学习进度的 LibraryProgressCard), 没有的用普通的知识库卡片
 */
export function KnowledgeBaseGrid({ items, stagger = false, cards }: { items: KnowledgeBase[]; stagger?: boolean; cards?: Record<string, React.ReactNode> }) {
  const locale = useLocale();
  return (
    <CardGrid>
      {items.map((kb, i) => (
        <li
          key={kb.id}
          className={stagger ? "animate-card-in" : undefined}
          style={stagger ? { animationDelay: `${Math.min(i, 8) * 45}ms` } : undefined}
        >
          {cards?.[kb.id] ?? <KnowledgeBaseCard
            href={routes.knowledgeBase(kb.id)}
            title={kb.name}
            description={kb.description}
            meta={formatDate(kb.created_at, locale)}
            footer={<DocumentCount count={kb.document_count} />}
            docs={kb.document_count}
          />}
        </li>
      ))}
    </CardGrid>
  );
}

function DocumentCount({ count }: { count: number }) {
  const t = useT();
  return (
    <span className="flex items-baseline gap-1.5 text-sm text-graphite">
      <span className="text-xl leading-none font-medium tracking-[-0.01em] text-ink/70 tabular-nums">{count}</span>
      {t.kb.documentsWord(count)}
    </span>
  );
}
