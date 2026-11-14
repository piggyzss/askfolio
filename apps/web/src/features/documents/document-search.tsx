"use client";

/**
 * 窄版文档列表上方的搜索框, 按文件名过滤 (只要有文档就显示).
 *
 * 每一行仍然由服务端渲染 (DocumentRow 里有 Server Action), 作为 rows 传进来;
 * 这里只按文件名决定显示哪些 - 客户端组件可以接收服务端渲染好的元素当参数.
 */

import { Fragment, useState } from "react";
import { SearchIcon } from "@/components/ui/icons";
import { composerFrameClasses } from "@/components/ui/input";

/** action: 搜索框右边的操作 (圆形上传按钮), 和搜索框同一行 */
export function DocumentSearch({
  rows,
  action,
}: {
  rows: { id: string; name: string; row: React.ReactNode }[];
  action?: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? rows.filter((r) => r.name.toLowerCase().includes(q)) : rows;

  return (
    <>
      {/* sticky: 列表在面板里滚动时, 搜索框留在上面 (白底挡住滚上去的行; 侧栏和抽屉都是白底).
          离标题栏的距离全在自己的 pt-4 里 (16px, 和右边提问框离标题栏的距离一样), 外面的滚动区上方不留内边距:
          吸顶的 top-0 是从滚动区的内边距里面算的, 外面留了内边距, 停住时上方就有一道缝, 滚上去的行会从缝里露出来 */}
      {/* pr-1: 右边多留一点, 搜索框右边的按钮不贴着侧栏的滚动条 */}
      <div className="sticky top-0 z-20 flex items-center gap-2 bg-surface pt-4 pr-1 pb-2">
        {/* 悬停和聚焦的效果和提问框 (composer) 一样: 聚焦时淡品牌色边框 + 轻轻浮起的阴影 */}
        <label className={`flex h-9 min-w-0 flex-1 items-center gap-2 rounded-full px-3.5 text-graphite ${composerFrameClasses()}`}>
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
        {action}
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
