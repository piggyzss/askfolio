/**
 * 页面头部概况那一行里的文档统计: "7 documents · 255 chunks"; 有没就绪的时是 "2 of 7 ready", 前面一个跳动的小点.
 * 数字用 MetaFigure (大一号, 墨色), 说明文字是这一行的灰色小字. 后面跟一个 "·", 接页面写的创建时间.
 */

import { MetaFigure } from "@/components/ui/meta-figure";
import type { Document } from "@/lib/api/client";
import { getT } from "@/lib/i18n-server";
import { documentCounts } from "@askfolio/core/documents";

export async function DocumentStats({ documents, indexing }: { documents: Document[]; indexing: boolean }) {
  const { total, ready, chunks } = documentCounts(documents);
  const t = (await getT()).documents.stats;
  return (
    <>
      {indexing && <span aria-hidden className="size-1.5 self-center animate-pulse rounded-full bg-brand" />}
      {ready < total ? (
        // 文案里的 {ready} {total} 换成放大的数字 (中英文语序不同, 数字的位置由文案定)
        <span>
          {t.readyOf.split(/(\{ready\}|\{total\})/).map((part, i) =>
            part === "{ready}" ? (
              <MetaFigure key={i}>{ready}</MetaFigure>
            ) : part === "{total}" ? (
              <MetaFigure key={i}>{total}</MetaFigure>
            ) : (
              part
            ),
          )}
        </span>
      ) : (
        <span>
          <MetaFigure>{total}</MetaFigure> {t.documentsWord(total)}
        </span>
      )}
      {chunks > 0 && (
        <>
          <span aria-hidden>·</span>
          <span>
            <MetaFigure>{chunks}</MetaFigure> {t.chunksWord(chunks)}
          </span>
        </>
      )}
      <span aria-hidden>·</span>
    </>
  );
}
