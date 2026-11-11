/**
 * 页面头部概况那一行里的文档统计: "7 documents · 255 chunks"; 有没就绪的时是 "2 of 7 ready", 前面一个跳动的小点.
 * 数字用 MetaFigure (大一号, 墨色), 说明文字是这一行的灰色小字. 后面跟一个 "·", 接页面写的创建时间.
 */

import { MetaFigure } from "@/components/ui/meta-figure";
import type { Document } from "@/lib/api/client";
import { pluralWord } from "@/lib/format";
import { documentCounts } from "./summary";

export function DocumentStats({ documents, indexing }: { documents: Document[]; indexing: boolean }) {
  const { total, ready, chunks } = documentCounts(documents);
  return (
    <>
      {indexing && <span aria-hidden className="size-1.5 self-center animate-pulse rounded-full bg-brand" />}
      {ready < total ? (
        <span>
          <MetaFigure>{ready}</MetaFigure> of <MetaFigure>{total}</MetaFigure> ready
        </span>
      ) : (
        <span>
          <MetaFigure>{total}</MetaFigure> {pluralWord(total, "document")}
        </span>
      )}
      {chunks > 0 && (
        <>
          <span aria-hidden>·</span>
          <span>
            <MetaFigure>{chunks}</MetaFigure> {pluralWord(chunks, "chunk")}
          </span>
        </>
      )}
      <span aria-hidden>·</span>
    </>
  );
}
