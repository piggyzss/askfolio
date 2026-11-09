"use client";

/**
 * 窄版文档列表上方的搜索框, 按文件名过滤 (只要有文档就显示).
 *
 * 每一行仍然由服务端渲染 (DocumentRow 里有 Server Action), 作为 rows 传进来;
 * 这里只按文件名决定显示哪些 - 客户端组件可以接收服务端渲染好的元素当参数.
 */

import { Fragment, useState } from "react";
import { SearchIcon } from "@/components/ui/icons";

export function DocumentSearch({ rows }: { rows: { id: string; name: string; row: React.ReactNode }[] }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? rows.filter((r) => r.name.toLowerCase().includes(q)) : rows;

  return (
    <>
      {/* sticky: 列表在面板里滚动时, 搜索框留在上面.
          pt-2 加上外面滚动区的 p-2, 离标题栏 16px, 和右边提问框离标题栏的距离一样 */}
      <div className="sticky top-0 z-20 bg-surface pt-2 pb-2">
        {/* 悬停和聚焦的效果和提问框 (composer) 一样: 聚焦时淡品牌色边框 + 轻轻浮起的阴影 */}
        <label className="flex h-9 items-center gap-2 rounded-full border border-line-strong bg-surface px-3.5 text-graphite transition-[border-color,box-shadow] duration-200 hover:border-graphite/40 focus-within:border-brand/50 focus-within:shadow-composer-focus">
          <SearchIcon className="size-3.5 shrink-0" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name"
            aria-label="Filter documents by name"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-graphite/60"
          />
        </label>
      </div>
      {shown.length > 0 ? (
        <ul className="space-y-0.5">
          {shown.map((r) => (
            <Fragment key={r.id}>{r.row}</Fragment>
          ))}
        </ul>
      ) : (
        <p className="px-2 py-6 text-center text-sm text-graphite">No documents match &ldquo;{query.trim()}&rdquo;.</p>
      )}
    </>
  );
}
