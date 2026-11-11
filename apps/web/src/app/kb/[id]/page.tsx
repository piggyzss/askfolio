/**
 * 知识库详情页 - 链路 A 前半段在页面上的入口.
 *
 * 和首页一样是 Server Component: 服务端直接 await 两个接口, 渲染好再给浏览器.
 * 只有需要浏览器能力的部分才拆成客户端组件: 提问框, 上传表单, 自动刷新, 主人的操作按钮.
 *
 * 主人和访客看到的不一样: 这里只取数, 再选一种布局 -
 *   主人   左右两栏的工作区: 文档 + 问答 (features/knowledge-base/kb-workspace.tsx)
 *   访客   别人公开的知识库是只读的, 只有文档列表 (features/documents/read-only-documents.tsx)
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

import { cookies } from "next/headers";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { BackLink } from "@/components/ui/back-link";
import { VisibilityBadge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { Tour } from "@/components/ui/tour";
import { getKnowledgeBase, getLlmSettings, listDocuments } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { isOwner } from "@/lib/auth/session";
import { formatCalendarDate } from "@/lib/format";
import { routes } from "@/lib/routes";
import { AskPanel } from "@/features/ask/ask-panel";
import { quotaSummary } from "@/features/ask/quota";
import { AutoRefresh } from "@/features/documents/auto-refresh";
import { DocumentDetail, DocumentDetailSkeleton, DocumentMeta } from "@/features/documents/document-detail";
import { DocumentDrawer } from "@/features/documents/document-drawer";
import { DocumentsButton, DocumentsPanel } from "@/features/documents/documents-panel";
import { ReadOnlyDocuments } from "@/features/documents/read-only-documents";
import { DocumentStats } from "@/features/documents/document-stats";
import { summarizeDocuments } from "@/features/documents/summary";
import { KbWorkspace, SidebarToggle } from "@/features/knowledge-base/kb-workspace";
import { SIDEBAR_COOKIE } from "@/lib/sidebar-cookie";
import { KnowledgeBaseActions } from "@/features/knowledge-base/owner-actions";

type Props = {
  params: Promise<{ id: string }>;
  // doc: 打开哪个文档; from / to: 从回答的引用点过来时, 原文里要高亮的字符区间
  searchParams: Promise<{ doc?: string; from?: string; to?: string }>;
};

export default async function KnowledgeBasePage({ params, searchParams }: Props) {
  // Next.js 15 起 params 是 Promise, 要 await
  const { id } = await params;
  const { doc: docId, from, to } = await searchParams;
  const highlight = from && to ? { from: Number(from), to: Number(to) } : undefined;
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
  const empty = summary.total === 0;
  // 要打开的文档直接从列表里找: 不用再请求一次; 找不到 (已删除, 别的知识库的 id) 就当没打开
  const openDoc = docs.items.find((d) => d.id === docId);
  const documents = { kbId: id, documents: docs.items, summary, activeId: docId };
  // 文档侧栏上次是不是收起的 (宽屏才有侧栏): 服务端就按它渲染, 打开页面不闪
  const sidebarCollapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";

  return (
    // 新知识库 (主人, 还没有文档) 的分步引导: 上传 → 后台索引 → 提问. 叉掉或走完一遍后不再出现
    <Tour id="new-kb" total={3} enabled={owner && empty} skipFirstWhenDisabled>
      <BackLink href={routes.home}>Back</BackLink>

      {/* 工作区用紧凑的页面头部: 省下高度, 下面两块面板 (上传, 提问框) 第一屏就能完整看到 */}
      <section className={`animate-rise ${owner ? "mt-5" : "mt-8"}`}>
        <PageHeader
          compact={owner}
          eyebrow={owner ? undefined : "Public knowledge base"}
          title={kb.name}
          actions={owner && <KnowledgeBaseActions kb={kb} />}
          description={kb.description}
          // 知识库的概况都在这一行: 可见性, 文档统计, 创建时间. 和前面的描述同一种字体, 字号 (13px 灰色),
          // 只有文档数, 块数大一点 (MetaFigure), 颜色不变; 日期不强调. 文档数原来在侧栏标题旁的数字徽标里, 挪到这里
          meta={
            <>
              <VisibilityBadge visibility={kb.visibility} />
              <span className="flex flex-wrap items-baseline gap-x-1.5">
                {!empty && <DocumentStats documents={docs.items} indexing={summary.inFlight} />}
                <span>created {formatCalendarDate(kb.created_at)}</span>
              </span>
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

      {/* 文档抽屉开着时不轮询: 每次刷新都会在服务端重新取一遍抽屉里的原文 (几十 KB), 而它不会变.
          关上抽屉就接着轮询; 抽屉开着的这段时间, 列表和提问框的状态停在打开时那一刻 */}
      <AutoRefresh active={summary.inFlight && !openDoc} />

      {owner ? (
        <KbWorkspace
          empty={empty}
          indexing={summary.inFlight}
          initialCollapsed={sidebarCollapsed}
          documents={<DocumentsPanel {...documents} />}
          ask={
            <AskPanel
              kbId={id}
              kbName={kb.name}
              documents={summary}
              // 提问框左下角的 ⓘ: 这次会用谁的模型, 免费额度还剩多少
              quota={llm ? quotaSummary(llm) : undefined}
              className="lg:min-h-[max(32rem,calc(100dvh_-_18rem))]"
              // Ask 左边: 宽屏的文档侧栏开关 (收起 / 展开都是它, 位置不变)
              headerLeading={<SidebarToggle />}
              // 标题栏 History 旁边的 Documents 入口: 只在窄屏 (点开是抽屉)
              headerExtra={!empty && <DocumentsButton {...documents} />}
            />
          }
        />
      ) : (
        <ReadOnlyDocuments {...documents} />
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
                  // key 带上高亮区间: 点另一个引用 (同一文档的另一段) 时重新挂载, 滚到新的位置
                  <Suspense key={`${openDoc.id}:${from}-${to}`} fallback={<DocumentDetailSkeleton />}>
                    <DocumentDetail doc={openDoc} highlight={highlight} />
                  </Suspense>
                ),
              }
            : null
        }
      />
    </Tour>
  );
}
