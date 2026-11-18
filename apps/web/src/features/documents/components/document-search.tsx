"use client";

/**
 * 窄版文档列表上方的搜索框, 按文件名过滤 (只要有文档就显示).
 *
 * 每一行仍然由服务端渲染 (DocumentRow 里有 Server Action), 作为 rows 传进来;
 * 这里只按文件名决定显示哪些 - 客户端组件可以接收服务端渲染好的元素当参数.
 */

import { Fragment, useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { SearchField } from "@/components/ui/input";

/** action: 搜索框右边的操作 (Upload file 按钮), 和搜索框同一行 */
export function DocumentSearch({
  rows,
  action,
  header,
}: {
  rows: { id: string; name: string; row: React.ReactNode }[];
  action?: React.ReactNode;
  /** 列表上面的表头 (有匹配的行时才显示) */
  header?: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const t = useT().documents.search;
  const q = query.trim().toLowerCase();
  const shown = q ? rows.filter((r) => r.name.toLowerCase().includes(q)) : rows;

  return (
    <>
      {/* sticky: 整页往下滚时, 搜索框停在站点顶栏下面 (顶栏 h-14 / md:h-16, 也是吸顶的), 白底挡住滚上去的行.
          离卡片顶边的距离全在自己的 pt-4 / md:pt-6 里: 吸顶时这段白底也跟着, 滚上去的行不会从缝里露出来 */}
      <div className="sticky top-(--header-h) z-20 flex items-center gap-2 bg-surface pt-4 pb-2 md:pt-6">
        {/* 悬停和聚焦的效果和提问框 (composer) 一样: 聚焦时淡品牌色边框 + 轻轻浮起的阴影 */}
        <SearchField value={query} onChange={setQuery} placeholder={t.placeholder} label={t.label} className="flex-1" />
        {action}
      </div>
      {shown.length > 0 ? (
        <>
          {header}
          <ul className="divide-y divide-line">
            {shown.map((r) => (
              <Fragment key={r.id}>{r.row}</Fragment>
            ))}
          </ul>
        </>
      ) : (
        <p className="px-2 py-6 text-center text-sm text-graphite">{t.noMatch(query.trim())}</p>
      )}
    </>
  );
}
