/**
 * 访客看别人公开的知识库 (Server Component): 只有一个只读的文档列表 - 没有提问框, 上传, 删除, 重试.
 * 这只是界面; 权限由后端保证 (访客调用这些接口一样是 404).
 */

import { CountBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyBoxArt } from "@/components/illustrations/scenes";
import type { Document } from "@/lib/api/client";
import { plural } from "@/lib/format";
import type { DocumentSummary } from "@/types/documents";
import { DocumentList } from "./document-list";
import { IndexingBadge } from "./documents-panel";

export function ReadOnlyDocuments({
  kbId,
  documents,
  summary,
}: {
  kbId: string;
  documents: Document[];
  summary: DocumentSummary;
}) {
  const empty = summary.total === 0;
  return (
    <section className="mt-14">
      <SectionHeader
        title="Documents"
        badges={
          <>
            <CountBadge>{summary.total}</CountBadge>
            <IndexingBadge summary={summary} />
          </>
        }
        description={!empty && `${summary.ready} of ${plural(summary.total, "document")} ready.`}
      />
      <div className="mt-5">
        {empty ? (
          <EmptyState art={<EmptyBoxArt className="w-40" />} title="No documents yet">
            The owner hasn&apos;t uploaded anything to this knowledge base.
          </EmptyState>
        ) : (
          <DocumentList kbId={kbId} documents={documents} />
        )}
      </div>
    </section>
  );
}
