/**
 * 知识库详情页 —— 链路 A 前半段在页面上的入口。
 *
 * 和首页一样是 Server Component：服务端直接 await 两个接口，渲染好再给浏览器。
 * 只有需要浏览器能力的部分才拆成客户端组件：提问框、上传表单、自动刷新、主人的操作按钮。
 *
 * 主人和访客看到的不一样：别人公开的知识库是只读的 —— 没有提问框、上传、删除、重试、设置。
 * 这只是界面；权限由后端保证（访客调用这些接口一样是 404）。
 *
 * 数据流：
 *   选文件 → 上传 → Server Action → FastAPI 存下来并入队 → 返回 pending
 *   → revalidatePath 让列表出现这条 pending 文档
 *   → AutoRefresh 每 2 秒 router.refresh()，直到没有 pending/processing
 *   → 后台 worker 处理完，下一次刷新看到 ready
 */

import { Alert } from "@/components/ui/alert";
import { BackLink } from "@/components/ui/back-link";
import { Badge, VisibilityBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { Tour, TourStep } from "@/components/ui/tour";
import { FileIcon } from "@/components/ui/icons";
import { getKnowledgeBase, listDocuments } from "@/lib/api/client";
import { isOwner } from "@/lib/auth/session";
import { summarizeDocuments } from "@/features/documents/summary";
import { formatDate, plural } from "@/lib/format";
import { loadPage } from "@/lib/api/load-page";
import { UPLOAD_HINT } from "@/features/documents/upload-rules";
import { AskPanel } from "@/features/ask/ask-panel";
import { AutoRefresh } from "@/features/documents/auto-refresh";
import { DocumentList } from "@/features/documents/document-list";
import { KnowledgeBaseActions } from "@/features/knowledge-base/owner-actions";
import { UploadForm } from "@/features/documents/upload-form";
import { routes } from "@/lib/routes";

export default async function KnowledgeBasePage({ params }: { params: Promise<{ id: string }> }) {
  // Next.js 15 起 params 是 Promise，要 await
  const { id } = await params;
  const [kb, docs] = await loadPage(Promise.all([getKnowledgeBase(id), listDocuments(id)]), routes.knowledgeBase(id));
  const owner = await isOwner(kb);
  const summary = summarizeDocuments(docs.items);

  return (
    // 新知识库（主人、还没有文档）的分步引导：上传 → 后台索引 → 提问。叉掉或走完一遍后不再出现
    <Tour id="new-kb" total={3} enabled={owner && summary.total === 0} skipFirstWhenDisabled>
      <BackLink href={routes.home}>Back</BackLink>

      <section className="mt-8 animate-rise">
        <PageHeader
          eyebrow={owner ? "Knowledge base" : "Public knowledge base"}
          title={kb.name}
          actions={owner && <KnowledgeBaseActions kb={kb} />}
          description={kb.description}
          meta={
            <>
              <VisibilityBadge visibility={kb.visibility} />
              <span className="font-mono text-xs">created {formatDate(kb.created_at)}</span>
            </>
          }
        />

        {owner ? (
          // 链路 B 的入口（Day 4）：进入知识库后最先看到的就是提问框。只有主人能问（提问消耗主人的 LLM 费用）
          <TourStep step={2} title="Then ask away" text="Once a document is ready, ask anything about this knowledge base here.">
            <AskPanel kbId={id} documents={summary} className="mt-8" />
          </TourStep>
        ) : (
          <Alert tone="info" className="mt-8">
            You&apos;re viewing someone else&apos;s public knowledge base. You can read its documents, but not ask
            questions or make changes.
          </Alert>
        )}
      </section>

      {/* 链路 A 的入口：上传属于「文档」这件事，所以和文档列表放在一起 */}
      <section className="mt-14">
        {/* 空状态时上传入口换成下面的大拖放区：右上角不放按钮，说明也不重复（拖放区里有格式说明） */}
        <TourStep
          step={1}
          side="top"
          title="Indexing runs in the background"
          text="Each file shows Queued, then Ready. It usually takes a few seconds."
        >
          <SectionHeader
            title="Documents"
            badges={
              <>
                <Badge mono>{summary.total}</Badge>
                {summary.inFlight && (
                  <span className="flex items-center gap-1.5 text-xs font-normal text-brand">
                    <span className="size-1.5 animate-pulse rounded-full bg-current" />
                    Indexing
                  </span>
                )}
              </>
            }
            description={
              summary.total > 0 &&
              (owner ? `${UPLOAD_HINT} each.` : `${summary.ready} of ${plural(summary.total, "document")} ready.`)
            }
            actions={owner && summary.total > 0 && <UploadForm kbId={id} />}
          />
        </TourStep>
        <AutoRefresh active={summary.inFlight} />

        <div className="mt-5">
          {summary.total > 0 ? (
            <DocumentList kbId={id} documents={docs.items} owner={owner} />
          ) : owner ? (
            <UploadForm
              kbId={id}
              variant="dropzone"
              guide={{ step: 0, title: "Start here", text: "Drop a Markdown or text file, or click to choose one." }}
            />
          ) : (
            <EmptyState icon={<FileIcon className="size-5" />} title="No documents yet">
              The owner hasn&apos;t uploaded anything to this knowledge base.
            </EmptyState>
          )}
        </div>
      </section>
    </Tour>
  );
}
