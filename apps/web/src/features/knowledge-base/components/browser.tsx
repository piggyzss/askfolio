"use client";

/**
 * 首页 "Your libraries" 区块: 标题 + 网格. 数据由页面在服务端取好传进来.
 * 还没有知识库时网格的位置放示例想法 (StarterGrid).
 * 以前区块头右边有一个按名字和描述过滤的搜索框: 2026-12-02 顶栏有了全站搜索, 作者要求去掉 (两个搜索框重复).
 * 以前还有 All / Private / Public 筛选: 「私有 / 公开」在界面上收起来了 (知识库一律私有, 见 docs/product/design-log.md).
 */

import { useT } from "@/components/layout/locale-provider";
import { SectionHeader } from "@/components/ui/section-header";
import type { KnowledgeBase } from "@/lib/api/client";
import { KnowledgeBaseGrid } from "./grid";
import { StarterGrid } from "./starter-grid";

/** cards: 页面做好的卡片 (带学习进度), 见 grid.tsx */
export function YourKnowledgeBases({ items, cards }: { items: KnowledgeBase[]; cards?: Record<string, React.ReactNode> }) {
  const t = useT().kb.browser;
  const empty = items.length === 0;

  return (
    <>
      <SectionHeader title={t.title} description={empty && <span className="text-brand">{t.emptyHint}</span>} />
      <div className="mt-6">{empty ? <StarterGrid /> : <KnowledgeBaseGrid items={items} cards={cards} />}</div>
    </>
  );
}
