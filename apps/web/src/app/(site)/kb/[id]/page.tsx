/**
 * 知识库详情页 - 链路 A 前半段在页面上的入口.
 *
 * 和首页一样是 Server Component: 服务端直接 await 两个接口, 渲染好再给浏览器.
 * 只有需要浏览器能力的部分才拆成客户端组件: 提问框, 上传表单, 自动刷新, 主人的操作按钮.
 *
 * 主人和访客看到的不一样: 这里只取数, 再选一种布局 -
 *   主人   三个标签 Documents / Ask / Learn (学习链路: 上传 → 提问 → 学习, 见 docs/ideas/learn/learning-loop.md);
 *          打开哪个标签见 lib/kb-tab.ts (?tab= → 上次停在的标签 → 空知识库 Documents, 否则 Ask);
 *          三块都在服务端渲染好, 换标签只在浏览器里换显示, 不回服务器 (features/knowledge-base/components/kb-workspace.tsx)
 *   访客   别人公开的知识库是只读的, 只有文档列表 (features/documents/components/read-only-documents.tsx)
 *   公共库 平台收录的开源文档 (kb.catalog): 头部「公共 · 许可证」+ 添加 / 移除, 来源卡片代替上传;
 *          没添加 = 只能看文档 (提示先添加), 添加了 = Documents (只读) / Ask / Learn 三个标签 (docs/ideas/rag/web-docs-source.md)
 * 这只是界面; 权限由后端保证 (访客调用这些接口一样是 404).
 *
 * 数据流:
 *   选文件 → 上传 → Server Action → FastAPI 存下来并入队 → 返回 pending
 *   → revalidatePath 让列表出现这条 pending 文档
 *   → AutoRefresh 每 2 秒问一次文档状态的指纹, 变了才 router.refresh(), 直到没有 pending/processing
 *   → 后台 worker 处理完, 下一次刷新看到 ready
 *
 * 查看文档不离开这一页: 地址带上 ?doc=<id> 时在右侧抽屉里打开 (features/documents/components/document-drawer.tsx).
 */

import { cookies } from "next/headers";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { getKnowledgeBase, getLlmSettings, getPublicLibrary, getStars, listDocuments, listSuggestions } from "@/lib/api/client";
import { getFeatures } from "@/lib/features";
import { loadPage } from "@/lib/api/load-page";
import { isOwner } from "@/lib/auth/session";
import { formatCalendarDate } from "@askfolio/core/format";
import { getLocale, getT } from "@/lib/i18n-server";
import { desktopPlatform } from "@/lib/desktop-server";
import { routes } from "@/lib/routes";
import { AskPanel } from "@/features/ask/components/ask-panel";
import { quotaSummary } from "@askfolio/core/quota";
import { AutoRefresh } from "@/features/documents/components/auto-refresh";
import { DocumentDetail, DocumentDetailSkeleton, DocumentMeta } from "@/features/documents/components/document-detail";
import { DocumentDrawer } from "@/features/documents/components/document-drawer";
import { DocumentsPanel } from "@/features/documents/components/documents-panel";
import { ReadOnlyDocuments } from "@/features/documents/components/read-only-documents";
import { DocumentStats } from "@/features/documents/components/document-stats";
import { statusKey, summarizeDocuments } from "@/features/documents/utils/summary";
import { KbWorkspace } from "@/features/knowledge-base/components/kb-workspace";
import { LearnPanel } from "@/features/learn/components/learn-panel";
import { KB_TAB_COOKIE, resolveKbTab } from "@/lib/kb-tab";
import { KnowledgeBaseActions, ReaderActions } from "@/features/knowledge-base/components/owner-actions";
import { AddButton } from "@/features/public-libraries/components/add-button";
import { CatalogCard } from "@/features/public-libraries/components/catalog-card";
import { RemoveButton } from "@/features/public-libraries/components/remove-button";

type Props = {
  params: Promise<{ id: string }>;
  // doc: 打开哪个文档; from / to: 从回答的引用点过来时, 原文里要高亮的字符区间
  // tab: 打开哪个标签 (分享的链接带着它). ?ask= / ?quiz= 由 Ask / Learn 自己在浏览器里读 (换标签不回服务器)
  searchParams: Promise<{ doc?: string; from?: string; to?: string; tab?: string }>;
};

export default async function KnowledgeBasePage({ params, searchParams }: Props) {
  // Next.js 15 起 params 是 Promise, 要 await
  const { id } = await params;
  const { doc: docId, from, to, tab: tabParam } = await searchParams;
  const highlight = from && to ? { from: Number(from), to: Number(to) } : undefined;
  const [kb, docs, llm, suggestions] = await loadPage(
    Promise.all([
      getKnowledgeBase(id),
      listDocuments(id),
      // 只用来显示提问区块的额度提示: 取不到就不显示那个 ⓘ, 不影响页面
      getLlmSettings().catch(() => null),
      // Ask 的建议问题 (从文档里出的): 取不到就用通用的几句, 不影响页面
      listSuggestions(id).catch(() => []),
    ]),
    routes.knowledgeBase(id),
  );
  const owner = await isOwner(kb);
  // 公共知识库: 我添加了没有 (添加了才能问、能练). 取不到不能当成「没添加」(会给已添加的人显示「添加」): 照常走出错页
  const catalog = kb.catalog ?? null;
  const added = catalog ? (await loadPage(getPublicLibrary(id), routes.knowledgeBase(id))).added : false;
  const usable = owner || added;
  // 不是主人又能看到私有知识库: 是通过分享链接加入的读者 (公开的另算访客)
  const reader = !owner && kb.visibility === "private";
  const [t, locale, desktop] = await Promise.all([getT(), getLocale(), desktopPlatform()]);
  // 星星 (features.stars): 开练的按钮上标「练一轮几颗」; 没开或取不到就不标
  const starCost = (await getFeatures()).stars ? ((await getStars().catch(() => null))?.costs.learn ?? null) : null;
  const summary = summarizeDocuments(docs.items);
  const empty = summary.total === 0;
  // 要打开的文档直接从列表里找: 不用再请求一次; 找不到 (已删除, 别的知识库的 id) 就当没打开
  const openDoc = docs.items.find((d) => d.id === docId);
  const documents = { kbId: id, documents: docs.items, summary, activeId: docId };
  // 上次停在哪个标签 (cookie 只属于这个知识库的路径): 服务端就按它渲染, 打开页面不闪
  const tab = resolveKbTab(tabParam, (await cookies()).get(KB_TAB_COOKIE)?.value, empty);

  return (
    // 新知识库没有分步引导: 每个标签的空状态自己说明下一步 (Documents 的拖放区, Ask / Learn 的 "Upload a file"),
    // Documents 标签旁的小点和状态胶囊的悬停说明告诉你 "在后台处理"
    <>
      {/* 桌面 App 里知识库在左侧栏切换, 不要 "‹ 返回" */}
      {!desktop && <BackLink href={routes.home}>{t.kb.page.back}</BackLink>}

      {/* 工作区用紧凑的页面头部: 省下高度, 下面两块面板 (上传, 提问框) 第一屏就能完整看到 */}
      <section className={`${desktop ? "" : "mt-5"} animate-rise`}>
        <PageHeader
          compact={owner}
          eyebrow={
            owner
              ? undefined
              : catalog
                ? t.publicLibraries.badge(catalog.license)
                : reader
                  ? t.kb.share.sharedEyebrow
                  : t.kb.page.publicEyebrow
          }
          title={kb.name}
          actions={
            owner ? (
              <KnowledgeBaseActions kb={kb} />
            ) : catalog ? (
              added ? (
                <RemoveButton kbId={kb.id} name={kb.name} />
              ) : (
                <AddButton kbId={kb.id} added={false} size="md" />
              )
            ) : (
              reader && <ReaderActions kbId={kb.id} />
            )
          }
          description={kb.description}
          // 知识库的概况都在这一行: 文档统计, 创建时间. 和前面的描述同一种字体, 字号 (13px 灰色),
          // 只有文档数, 块数大一点 (MetaFigure), 颜色不变; 日期不强调
          meta={
            <span className="flex flex-wrap items-baseline gap-x-1.5">
              {!empty && <DocumentStats documents={docs.items} indexing={summary.inFlight} />}
              <span>{t.kb.page.created(formatCalendarDate(kb.created_at, locale))}</span>
            </span>
          }
        />

        {catalog ? (
          <div className="mt-8 space-y-3">
            <CatalogCard catalog={catalog} />
            {!added && <Alert tone="hint">{t.publicLibraries.notAdded}</Alert>}
          </div>
        ) : (
          !owner && (
            <Alert tone="info" className="mt-8">
              {reader ? t.kb.share.sharedAlert : t.kb.page.visitorAlert}
            </Alert>
          )
        )}
      </section>

      {/* 文档抽屉开着时不轮询: 每次刷新都会在服务端重新取一遍抽屉里的原文 (几十 KB), 而它不会变.
          关上抽屉就接着轮询; 抽屉开着的这段时间, 列表和提问框的状态停在打开时那一刻 */}
      <AutoRefresh kbId={id} statusKey={statusKey(docs.items)} active={summary.inFlight && !openDoc} />

      {usable ? (
        // 和设置页一样: 标签在上面, 下面一块白色卡片放标签的内容. 三块都在这里渲染好, 换标签只在浏览器里换显示 (见 KbWorkspace)
        <KbWorkspace
          kbId={id}
          initialTab={tab}
          indexing={summary.inFlight}
          panels={{
            // 公共库的文档是平台的: 只读列表 (没有上传、删除)
            documents: owner ? <DocumentsPanel {...documents} /> : <ReadOnlyDocuments {...documents} inPanel />,
            // 提问框左下角的 ⓘ: 这次会用谁的模型, 免费额度还剩多少
            ask: <AskPanel
                kbId={id}
                kbName={kb.name}
                documents={summary}
                quota={llm ? quotaSummary(llm) : undefined}
                suggestions={suggestions.map((s) => s.question)}
              />,
            learn: <LearnPanel kbId={id} documents={summary} starCost={starCost} />,
          }}
        />
      ) : (
        <ReadOnlyDocuments {...documents} />
      )}

      {/* 相同方式共享 (CC BY-SA) 的公共库: 从它改出来的回答、题目、讲解也按同一个许可证提供 (2026-12-01 作者同意) */}
      {catalog?.share_alike && usable && (
        <p className="mt-4 text-xs leading-relaxed text-graphite">{t.publicLibraries.shareAlike(kb.name, catalog.license)}</p>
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
                  <Suspense key={`${openDoc.id}:${from}-${to}`} fallback={<DocumentDetailSkeleton label={t.documents.detail.loading} />}>
                    <DocumentDetail doc={openDoc} highlight={highlight} />
                  </Suspense>
                ),
              }
            : null
        }
      />
    </>
  );
}
