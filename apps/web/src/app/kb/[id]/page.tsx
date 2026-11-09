/**
 * 知识库详情页 - 链路 A 前半段在页面上的入口.
 *
 * 和首页一样是 Server Component: 服务端直接 await 两个接口, 渲染好再给浏览器.
 * 只有需要浏览器能力的部分才拆成客户端组件: 提问框, 上传表单, 自动刷新, 主人的操作按钮.
 *
 * 主人和访客看到的不一样: 别人公开的知识库是只读的 - 没有提问框, 上传, 删除, 重试, 设置.
 * 这只是界面; 权限由后端保证 (访客调用这些接口一样是 404).
 *
 * 数据流:
 *   选文件 → 上传 → Server Action → FastAPI 存下来并入队 → 返回 pending
 *   → revalidatePath 让列表出现这条 pending 文档
 *   → AutoRefresh 每 2 秒 router.refresh(), 直到没有 pending/processing
 *   → 后台 worker 处理完, 下一次刷新看到 ready
 *
 * 查看文档不离开这一页: 地址带上 ?doc=<id> 时在右侧抽屉里打开 (features/documents/document-drawer.tsx).
 */

import { Alert } from "@/components/ui/alert";
import { BackLink } from "@/components/ui/back-link";
import { CountBadge, VisibilityBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { panelClasses } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { PanelHeader } from "@/components/ui/panel-header";
import { SectionHeader } from "@/components/ui/section-header";
import { Tour, TourStep } from "@/components/ui/tour";
import { EmptyBoxArt } from "@/components/illustrations/scenes";
import { getKnowledgeBase, getLlmSettings, listDocuments } from "@/lib/api/client";
import { isOwner } from "@/lib/auth/session";
import { documentTotals, summarizeDocuments } from "@/features/documents/summary";
import { formatDate, plural } from "@/lib/format";
import { loadPage } from "@/lib/api/load-page";
import { AskPanel } from "@/features/ask/ask-panel";
import { quotaSummary } from "@/features/ask/quota";
import { AutoRefresh } from "@/features/documents/auto-refresh";
import { DocumentList } from "@/features/documents/document-list";
import { KnowledgeBaseActions } from "@/features/knowledge-base/owner-actions";
import { PanelDrop, UploadForm } from "@/features/documents/upload-form";
import { routes } from "@/lib/routes";
import { Suspense } from "react";
import { DocumentDetail, DocumentDetailSkeleton, DocumentMeta } from "@/features/documents/document-detail";
import { DocumentDrawer } from "@/features/documents/document-drawer";
import { DocumentsSheet } from "@/features/documents/documents-sheet";

// 左栏标题栏的上传表单: 拖到整个左栏的文件 (PanelDrop) 靠这个 id 交给它提交
const UPLOAD_FORM_ID = "kb-upload";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ doc?: string }>;
};

export default async function KnowledgeBasePage({ params, searchParams }: Props) {
  // Next.js 15 起 params 是 Promise, 要 await
  const { id } = await params;
  const { doc: docId } = await searchParams;
  const [kb, docs, llm] = await loadPage(
    Promise.all([
      getKnowledgeBase(id),
      listDocuments(id),
      // 只用来显示提问区块的额度提示: 取不到就不显示那个 ⓘ, 不影响页面
      getLlmSettings().catch(() => null),
    ]),
    routes.knowledgeBase(id),
  );
  const owner = await isOwner(kb);
  const summary = summarizeDocuments(docs.items);
  // 要打开的文档直接从列表里找: 不用再请求一次; 找不到 (已删除, 别的知识库的 id) 就当没打开
  const openDoc = docs.items.find((d) => d.id === docId);

  // 主人: 左右两栏的工作区 (空知识库也一样, 只是列表是空的); 访客只读, 只有文档列表
  const workspace = owner;
  const empty = summary.total === 0;

  // 提问框左下角的 ⓘ: 这次会用谁的模型, 免费额度还剩多少
  const quota = llm ? quotaSummary(llm) : undefined;

  const indexingBadge = summary.inFlight && (
    <span className="flex items-center gap-1.5 text-xs font-normal text-brand">
      <span className="size-1.5 animate-pulse rounded-full bg-current" />
      Indexing
    </span>
  );
  const compactList = <DocumentList kbId={id} documents={docs.items} owner={owner} compact activeId={docId} />;
  const indexingStep = { step: 1, title: "Indexing runs in the background", text: "Each file shows Queued, then Ready. It usually takes a few seconds." };

  return (
    // 新知识库 (主人, 还没有文档) 的分步引导: 上传 → 后台索引 → 提问. 叉掉或走完一遍后不再出现
    <Tour id="new-kb" total={3} enabled={owner && empty} skipFirstWhenDisabled>
      <BackLink href={routes.home}>Back</BackLink>

      {/* 工作区布局用紧凑的页面头部: 省下高度, 下面两块面板 (上传, 提问框) 第一屏就能完整看到 */}
      <section className={`animate-rise ${workspace ? "mt-5" : "mt-8"}`}>
        <PageHeader
          compact={workspace}
          eyebrow={workspace ? undefined : owner ? "Knowledge base" : "Public knowledge base"}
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

        {!owner && (
          <Alert tone="info" className="mt-8">
            You&apos;re viewing someone else&apos;s public knowledge base. You can read its documents, but not ask
            questions or make changes.
          </Alert>
        )}
      </section>

      <AutoRefresh active={summary.inFlight} />

      {workspace ? (
        // 工作区布局. 宽屏左栏是文档, 右栏是问答;
        // 窄屏只有问答, 文档收进标题右边的 "N documents" 按钮, 点开是抽屉.
        // 例外: 还没有文档时, 窄屏也把文档面板放在问答上面 - 上传是第一件要做的事, 不能藏在按钮里
        // 宽屏下两块面板高度固定 (跟着屏幕高度, 最少 32rem): 提问前后, 回答长短都不变, 内容在各自面板里滚动
        // grid-rows-[minmax(0,1fr)]: 行高锁死在容器高度. 默认的 auto 行会被内容撑高 (长回答把两块面板一起撑长)
        <div className="mt-6 flex flex-col gap-4 lg:grid lg:h-[max(32rem,calc(100dvh_-_18rem))] lg:grid-cols-[18rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-6">
          {/* 左栏: 标题栏 → 上传 (放在列表上面, 文档再多也一眼看到) → 列表.
              宽屏撑满这一行的固定高度, 文档多了在面板里滚动.
              relative z-10: 引导气泡向右伸到问答面板上, 要压在它上面 */}
          <aside
            className={`${panelClasses} ${empty ? "flex" : "hidden lg:flex"} relative z-10 flex-col lg:min-h-0`}
          >
            <TourStep {...indexingStep} side="right">
              <PanelHeader
                title="Documents"
                badges={indexingBadge}
                // 有文档时: 右边是上传按钮 (文件也能拖到整个面板上). 还没有文档时整块是拖放区, 不放按钮
                aside={!empty && <UploadForm kbId={id} variant="button" id={UPLOAD_FORM_ID} />}
              />
            </TourStep>
            {empty ? (
              // 还没有文档: 整块拖放区撑满面板, 第一次进来一眼就知道从哪里开始
              <div className="flex flex-1 flex-col p-2">
                <UploadForm
                  kbId={id}
                  variant="dropzone"
                  guide={{ step: 0, title: "Start here", text: "Drop a Markdown or text file, or click to choose one." }}
                />
              </div>
            ) : (
              <>
                <div className="min-h-0 flex-1 overflow-y-auto p-2">{compactList}</div>
                {/* 底部汇总: 文档少时把面板底部收住, 不空荡荡; 文档多了列表在中间滚, 这一行一直在 */}
                <p className="border-t border-line px-5 py-3 font-mono text-xs text-graphite">
                  {documentTotals(docs.items)}
                </p>
                <PanelDrop formId={UPLOAD_FORM_ID} />
              </>
            )}
          </aside>
          <TourStep
            step={2}
            side="top"
            title="Then ask away"
            text="Once a document is ready, ask anything about this knowledge base here."
          >
            <AskPanel
              kbId={id}
              kbName={kb.name}
              documents={summary}
              // 工作区只有主人能看到, 历史也只给主人看
              history
              quota={quota}
              className="lg:h-full"
              headerExtra={
                // 窄屏没有左栏: 文档入口放在 Ask 标题栏里 (还没有文档时文档面板就在上面, 不需要它).
                // 引导的第 2 步在窄屏上指向这个按钮 (左栏的那一步看不见)
                !empty && (
                  <span className="lg:hidden">
                    <TourStep {...indexingStep} side="bottom-end">
                      <DocumentsSheet total={summary.total} indexing={summary.inFlight}>
                        {/* 和宽屏左栏一致: 汇总 + 上传按钮在上, 下面是带搜索框的列表 */}
                        <div className="mb-3 flex items-center justify-between gap-3 px-1">
                          <p className="truncate font-mono text-xs text-graphite">{documentTotals(docs.items)}</p>
                          <UploadForm kbId={id} variant="button" />
                        </div>
                        {compactList}
                      </DocumentsSheet>
                    </TourStep>
                  </span>
                )
              }
            />
          </TourStep>
        </div>
      ) : (
        // 访客: 只读的文档列表
        <section className="mt-14">
          <SectionHeader
            title="Documents"
            badges={
              <>
                <CountBadge>{summary.total}</CountBadge>
                {indexingBadge}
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
              <DocumentList kbId={id} documents={docs.items} owner={false} />
            )}
          </div>
        </section>
      )}

      <DocumentDrawer
        closeHref={routes.knowledgeBase(id)}
        doc={
          openDoc
            ? {
                title: openDoc.filename,
                meta: <DocumentMeta doc={openDoc} />,
                // 抽屉先滑出来, 内容取到之前显示骨架; key: 换文档时重新显示骨架
                body: (
                  <Suspense key={openDoc.id} fallback={<DocumentDetailSkeleton />}>
                    <DocumentDetail doc={openDoc} />
                  </Suspense>
                ),
              }
            : null
        }
      />
    </Tour>
  );
}
