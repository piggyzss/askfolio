/**
 * 只读的文档列表 (Server Component): 没有上传, 删除, 重试. 这只是界面; 权限由后端保证 (调用这些接口一样是 404).
 *   单独一块 (访客看别人公开的知识库, 没有提问框): 上面一个「文档」小标题
 *   inPanel (添加了的公共知识库, 放在工作区的 Documents 标签里): 和自己知识库的文档面板一样的四周留白和带搜索框的列表,
 *   不再要小标题 (标签上已经写着 Documents)
 */

import { CountBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyBoxArt } from "@/components/illustrations/scenes";
import type { Document } from "@/lib/api/client";
import { getT } from "@/lib/i18n-server";
import type { DocumentSummary } from "@askfolio/core/documents";
import { DocumentList } from "./document-list";
import { IndexingBadge } from "./documents-panel";

export async function ReadOnlyDocuments({
  kbId,
  documents,
  summary,
  inPanel = false,
}: {
  kbId: string;
  documents: Document[];
  summary: DocumentSummary;
  inPanel?: boolean;
}) {
  const empty = summary.total === 0;
  const t = (await getT()).documents.readOnly;
  if (inPanel) {
    // 留白和 documents-panel.tsx 一样: 上面不留, 间距在列表搜索框自己的 pt-4 里
    return (
      <div className="flex-1 px-4 pb-4 md:px-6 md:pb-6">
        {empty ? (
          <div className="pt-4 md:pt-6">
            <EmptyState art={<EmptyBoxArt className="w-40" />} title={t.emptyTitle}>
              {t.emptyBody}
            </EmptyState>
          </div>
        ) : (
          <DocumentList kbId={kbId} documents={documents} compact readOnly />
        )}
      </div>
    );
  }
  return (
    <section className="mt-14">
      <SectionHeader
        title={t.title}
        badges={
          <>
            <CountBadge>{summary.total}</CountBadge>
            <IndexingBadge summary={summary} />
          </>
        }
        description={!empty && t.summary(summary.ready, summary.total)}
      />
      <div className="mt-5">
        {empty ? (
          <EmptyState art={<EmptyBoxArt className="w-40" />} title={t.emptyTitle}>
            {t.emptyBody}
          </EmptyState>
        ) : (
          <DocumentList kbId={kbId} documents={documents} />
        )}
      </div>
    </section>
  );
}
