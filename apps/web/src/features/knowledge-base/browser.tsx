"use client";

/**
 * 首页 "Your knowledge bases" 区块: 区块头右边是 All / Private / Public 筛选 + 搜索框 (按名字和描述, 不分大小写).
 * 搜索框聚焦时变宽, 把筛选往左推.
 * 数据由页面在服务端取好传进来; 筛选和搜索都只在浏览器里过滤, 不再请求.
 * 还没有知识库时不显示筛选和搜索, 网格的位置放示例想法 (StarterGrid).
 */

import { useState } from "react";
import { SearchField } from "@/components/ui/input";
import { SectionHeader } from "@/components/ui/section-header";
import { Segmented } from "@/components/ui/segmented";
import type { KnowledgeBase, Visibility } from "@/lib/api/client";
import { KnowledgeBaseGrid } from "./grid";
import { StarterGrid } from "./starter-grid";

type Filter = "all" | Visibility;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "private", label: "Private" },
  { value: "public", label: "Public" },
];

export function YourKnowledgeBases({ items }: { items: KnowledgeBase[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  // 点过筛选之后才让卡片依次进场: 刚打开页面时不播 (首页的进场动画只有主视觉那一处)
  const [switched, setSwitched] = useState(false);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = items.filter(
    (kb) =>
      (filter === "all" || kb.visibility === filter) &&
      (!q || kb.name.toLowerCase().includes(q) || (kb.description ?? "").toLowerCase().includes(q)),
  );
  const empty = items.length === 0;

  return (
    <>
      {/* 宽屏: 标题在左, 筛选 + 搜索在右, 垂直居中; 窄屏: 筛选 + 搜索另起一行 */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <SectionHeader
          title="Your knowledge bases"
          description={
            empty && (
              <span className="text-brand">
                You don&apos;t have any yet. Not sure where to start? Pick an idea and we&apos;ll fill in the details.
              </span>
            )
          }
        />
        {!empty && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {/* self-start: 窄屏竖排时不被拉满一整行 */}
            <div className="self-start sm:self-auto">
              <Segmented
                label="Filter by visibility"
                options={FILTERS}
                value={filter}
                onChange={(f) => {
                  setFilter(f);
                  setSwitched(true);
                }}
              />
            </div>
            {/* 聚焦时变宽, 把左边的筛选往左推 (整组靠右, 只能往左长).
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
                placeholder="Search by name or description"
                label="Search your knowledge bases"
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
          // key: 换了筛选就重新挂载, 卡片依次进场; 打字搜索不换 key, 每敲一个字整排重新进场太闹
          <KnowledgeBaseGrid key={filter} items={shown} stagger={switched} />
        ) : (
          <p className="py-10 text-center text-sm text-graphite">
            {q ? <>No knowledge bases match &ldquo;{query.trim()}&rdquo;.</> : `You don't have any ${filter} knowledge bases.`}
          </p>
        )}
      </div>
    </>
  );
}
