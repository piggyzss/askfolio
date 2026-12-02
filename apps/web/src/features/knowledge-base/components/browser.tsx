"use client";

/**
 * 首页 "Your libraries" 区块: 区块头右边是搜索框 (按名字和描述, 不分大小写), 聚焦时变宽.
 * 数据由页面在服务端取好传进来; 搜索只在浏览器里过滤, 不再请求.
 * 还没有知识库时不显示搜索, 网格的位置放示例想法 (StarterGrid).
 * 以前还有 All / Private / Public 筛选: 「私有 / 公开」在界面上收起来了 (知识库一律私有, 见 docs/product/design-log.md).
 */

import { useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { SearchField } from "@/components/ui/input";
import { SectionHeader } from "@/components/ui/section-header";
import type { KnowledgeBase } from "@/lib/api/client";
import { KnowledgeBaseGrid } from "./grid";
import { StarterGrid } from "./starter-grid";

/** cards: 页面做好的卡片 (带学习进度), 见 grid.tsx */
export function YourKnowledgeBases({ items, cards }: { items: KnowledgeBase[]; cards?: Record<string, React.ReactNode> }) {
  const t = useT().kb.browser;
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = items.filter((kb) => !q || kb.name.toLowerCase().includes(q) || (kb.description ?? "").toLowerCase().includes(q));
  const empty = items.length === 0;

  return (
    <>
      {/* 宽屏: 标题在左, 搜索在右, 垂直居中; 窄屏: 搜索另起一行 */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <SectionHeader
          title={t.title}
          description={
            empty && (
              <span className="text-brand">{t.emptyHint}</span>
            )
          }
        />
        {!empty && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {/* 聚焦时变宽 (靠右, 只能往左长).
                宽度的过渡单独放在外层: 0.45s + 先快后慢的缓动 (ease-out-quint), 起步干脆, 停得柔和;
                外框的边框 / 阴影还是自己的 0.2s, 两种过渡不混在一起 */}
            {/* 框里还有字时保持宽的: 点到别处不缩回去, 输入的内容不被挤短 */}
            <div
              className={`sm:transition-[width] sm:duration-[450ms] sm:ease-[cubic-bezier(0.22,1,0.36,1)] sm:focus-within:w-96 ${
                query ? "sm:w-96" : "sm:w-64"
              }`}
            >
              <SearchField
                value={query}
                onChange={setQuery}
                placeholder={t.searchPlaceholder}
                label={t.searchLabel}
                className="w-full"
              />
            </div>
          </div>
        )}
      </div>

      <div className="mt-6">
        {empty ? (
          <StarterGrid />
        ) : shown.length > 0 ? (
          <KnowledgeBaseGrid items={shown} cards={cards} />
        ) : (
          <p className="py-10 text-center text-sm text-graphite">
            {t.noMatch(query.trim())}
          </p>
        )}
      </div>
    </>
  );
}
