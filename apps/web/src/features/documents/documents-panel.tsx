/**
 * 主人工作区里的文档 (Server Component): 宽屏是左侧栏, 窄屏收进 Ask 标题栏里的 "Documents" 按钮.
 * 两处内容一样: 标题在上, 下面是带搜索框的紧凑列表 (每个文档一行), 上传是搜索框右边的圆形按钮.
 * 侧栏的摆放, 收起 / 展开见 knowledge-base/kb-workspace.tsx (开关在问答标题 Ask 的左边, 不在这里).
 */

import { PanelHeader } from "@/components/ui/panel-header";
import { TourStep } from "@/components/ui/tour";
import type { Document } from "@/lib/api/client";
import type { DocumentSummary } from "@/types/documents";
import { DocumentList } from "./document-list";
import { DocumentsSheet } from "./documents-sheet";
import { PanelDrop } from "./panel-drop";
import { UploadForm } from "./upload-form";

// 左栏标题栏的上传表单: 拖到整个左栏的文件 (PanelDrop) 靠这个 id 交给它提交
const UPLOAD_FORM_ID = "kb-upload";

// 新知识库引导的第 2 步 (编号从 0 开始): 指向 "文档在这里处理"
const INDEXING_STEP = {
  step: 1,
  title: "Indexing runs in the background",
  text: "Each file shows Queued, then Ready. It usually takes a few seconds.",
};

type Props = { kbId: string; documents: Document[]; summary: DocumentSummary; activeId?: string };

/** 有文档在处理: 标题旁边一个跳动的小点 + Indexing */
export function IndexingBadge({ summary }: { summary: DocumentSummary }) {
  if (!summary.inFlight) return null;
  return (
    <span className="flex items-center gap-1.5 text-xs font-normal text-brand">
      <span className="size-1.5 animate-pulse rounded-full bg-current" />
      Indexing
    </span>
  );
}

/** 宽屏左侧栏 (还没有文档时窄屏也显示): 标题栏 → 列表 (或拖放区) */
export function DocumentsPanel({ kbId, documents, summary, activeId }: Props) {
  const empty = summary.total === 0;
  return (
    <>
      {/* INDEXING_STEP 在 DocumentsButton 里还挂了一次: 宽屏指向这里, 窄屏指向那个按钮.
          同一时间只有一个看得见 (另一个在 hidden 的父元素里, 气泡也跟着隐藏), 所以不会出现两个气泡 */}
      {/* 气泡在 "Documents" 标题正下方, 小角朝上指着标题: 留在文档栏里 (侧栏 19rem, 气泡 18rem 放得下),
          不放到右边 - 那样会跑到问答区上面挡住提问框, 小角落在两栏的分界线上, 看不出指的是哪边 */}
      <TourStep {...INDEXING_STEP} side="bottom">
        {/* 标题栏只有标题. 上传是搜索框右边的圆形按钮 (和搜索框一起吸顶, 列表滚到哪都能上传; 文件也能拖到整个侧栏上).
            收起开关在问答标题 Ask 的左边; 文档数, 块数在页面头部的概况那一行 (app/(site)/kb/[id]/page.tsx).
            还没有文档时整块是拖放区, 里面是 "Upload file" 按钮 */}
        <PanelHeader title="Documents" />
      </TourStep>
      {empty ? (
        // 还没有文档: 整块拖放区撑满面板, 第一次进来一眼就知道从哪里开始
        <div className="flex flex-1 flex-col p-2">
          <UploadForm
            kbId={kbId}
            variant="dropzone"
            guide={{ step: 0, title: "Start here", text: "Drop a Markdown, PDF or Word file, or click to choose one." }}
          />
        </div>
      ) : (
        <>
          {/* 上面不留内边距: 吸顶的搜索框要贴着滚动区的顶边停住, 否则滚上去的行会从缝里露出来 (间距在搜索框自己的 pt-4 里) */}
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            <DocumentList
              kbId={kbId}
              documents={documents}
              compact
              activeId={activeId}
              searchAction={<UploadForm kbId={kbId} id={UPLOAD_FORM_ID} />}
            />
          </div>
          <PanelDrop formId={UPLOAD_FORM_ID} />
        </>
      )}
    </>
  );
}

/**
 * 窄屏没有左栏: 文档入口是 Ask 标题栏里的 "Documents" 按钮, 点开是抽屉 (宽屏上隐藏).
 * 还没有文档时不用它 (文档面板就在问答上面). 引导的第 2 步在窄屏上指向这个按钮
 */
export function DocumentsButton({ kbId, documents, summary, activeId }: Props) {
  return (
    <span className="lg:hidden">
      <TourStep {...INDEXING_STEP} side="bottom-end">
        <DocumentsSheet total={summary.total} indexing={summary.inFlight}>
          {/* 和宽屏侧栏一致: 带搜索框的列表, 上传按钮在搜索框右边. 不再放汇总那一行: 抽屉标题下面已经有文档数,
              大小和块数在页面头部的概况里 */}
          <DocumentList
            kbId={kbId}
            documents={documents}
            compact
            activeId={activeId}
            searchAction={<UploadForm kbId={kbId} />}
          />
        </DocumentsSheet>
      </TourStep>
    </span>
  );
}
