/**
 * 主人工作区 Documents 标签的内容 (Server Component): 带搜索框的紧凑列表 (每个文档一行),
 * 上传是搜索框右边的黑色按钮 (和搜索框一起吸顶; 文件也能拖到整块面板上), 它左边是白色的 "Add web page" (从网页导入);
 * 还没有文档时整块是拖放区, 下面一个 "Add web page".
 * 没有自己的标题栏: 上面的标签栏已经写着 Documents. 文档数, 块数在页面头部的概况那一行.
 * 外面的白色卡片由知识库页 (app/(site)/kb/[id]/page.tsx) 画.
 */

import type { Document } from "@/lib/api/client";
import { getT } from "@/lib/i18n-server";
import type { DocumentSummary } from "@/types/documents";
import { AskNudge } from "./ask-nudge";
import { DocumentList } from "./document-list";
import { PanelDrop } from "./panel-drop";
import { UploadForm } from "./upload-form";
import { WebImport } from "./web-import";

// 搜索框右边的上传表单: 拖到整块面板上的文件 (PanelDrop) 靠这个 id 交给它提交
const UPLOAD_FORM_ID = "kb-upload";

type Props = { kbId: string; documents: Document[]; summary: DocumentSummary; activeId?: string };

/** 有文档在处理: 标题旁边一个跳动的小点 + Indexing */
export async function IndexingBadge({ summary }: { summary: DocumentSummary }) {
  if (!summary.inFlight) return null;
  const t = await getT();
  return (
    <span className="flex items-center gap-1.5 text-xs font-normal text-brand">
      <span className="size-1.5 animate-pulse rounded-full bg-current" />
      {t.documents.indexing}
    </span>
  );
}

/** 列表 (或拖放区) */
export function DocumentsPanel({ kbId, documents, summary, activeId }: Props) {
  const empty = summary.total === 0;
  return (
    <>
      {empty ? (
        // 还没有文档: 整块拖放区撑满面板, 第一次进来一眼就知道从哪里开始
        // 四周的留白和其他标签的内容一样 (p-4 md:p-6)
        <div className="flex flex-1 flex-col p-4 md:p-6">
          <UploadForm kbId={kbId} variant="dropzone" />
          {/* 不放进拖放区里面: 拖放区整块是 file input 的 label, 里面再放按钮, 点到旁边也会弹出选文件 */}
          <div className="mt-3 flex justify-center">
            <WebImport kbId={kbId} size="sm" />
          </div>
        </div>
      ) : (
        <>
          {/* 列表不在卡片里单独滚动 (会在卡片里多出一条滚动条): 文档多了卡片跟着变高, 整页滚动,
              搜索框贴着站点顶栏吸顶 (见 document-search.tsx). 上面不留内边距: 间距在搜索框自己的 pt-4 里 */}
          <div className="flex-1 px-4 pb-4 md:px-6 md:pb-6">
            {/* 有文档 Ready 了, 还没进过 Ask: 提示下一步去提问 */}
            <AskNudge kbId={kbId} readyName={documents.find((d) => d.status === "ready")?.filename} />
            <DocumentList
              kbId={kbId}
              documents={documents}
              compact
              activeId={activeId}
              searchAction={
                <>
                  <WebImport kbId={kbId} />
                  <UploadForm kbId={kbId} id={UPLOAD_FORM_ID} />
                </>
              }
            />
          </div>
          <PanelDrop formId={UPLOAD_FORM_ID} />
        </>
      )}
    </>
  );
}
