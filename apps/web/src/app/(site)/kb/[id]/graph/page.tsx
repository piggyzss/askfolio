/**
 * 知识点图谱 (GraphRAG): 这个知识库的关键概念和它们之间的关系. 组件在 features/knowledge-base/components/concept-map/.
 * 能读这个知识库就能看; 只有主人能生成. 从知识库标题旁的「知识点图谱」进来.
 *
 * 点说明卡里的文档 / 出处不离开这一页: 地址带上 ?doc=<id> (和 from / to 高亮区间) 时在右侧抽屉里打开,
 * 和知识库页是同一个抽屉 (features/documents/components/document-drawer.tsx); 图上选中的知识点 / 联系还在.
 */

import { notFound } from "next/navigation";
import { getFeatures } from "@/lib/features";
import { Suspense } from "react";
import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { DocumentDetail, DocumentDetailSkeleton, DocumentMeta } from "@/features/documents/components/document-detail";
import { DocumentDrawer } from "@/features/documents/components/document-drawer";
import { ConceptMap } from "@/features/knowledge-base/components/concept-map/concept-map";
import { getGraph, getKnowledgeBase, listDocuments } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { isOwner } from "@/lib/auth/session";
import { desktopPlatform } from "@/lib/desktop-server";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ doc?: string; from?: string; to?: string }>;
};

export default async function GraphPage({ params, searchParams }: Props) {
  // 还没上线 (lib/features.ts): 线上直接打开也是 404
  if (!(await getFeatures()).more_ways) notFound();
  const { id } = await params;
  const { doc: docId, from, to } = await searchParams;
  const highlight = from && to ? { from: Number(from), to: Number(to) } : undefined;
  const [kb, graph, docs] = await loadPage(
    Promise.all([getKnowledgeBase(id), getGraph(id), listDocuments(id)]),
    routes.knowledgeBaseGraph(id),
  );
  const [dict, desktop, owner] = await Promise.all([getT(), desktopPlatform(), isOwner(kb)]);
  const t = dict.kb.graph;
  // 找不到 (已删除, 别的知识库的 id) 就当没打开
  const openDoc = docs.items.find((d) => d.id === docId);

  return (
    <>
      <BackLink href={routes.knowledgeBase(id)}>{kb.name}</BackLink>
      <section className={`${desktop ? "" : "mt-5"} animate-rise`}>
        <PageHeader compact eyebrow={kb.name} title={t.title} description={t.description} />
      </section>
      <div className="mt-8">
        <ConceptMap kbId={id} graph={graph} owner={owner} />
      </div>

      <DocumentDrawer
        closeHref={routes.knowledgeBaseGraph(id)}
        doc={
          openDoc
            ? {
                title: openDoc.filename,
                meta: <DocumentMeta doc={openDoc} />,
                // key 带上高亮区间: 点另一条出处 (同一文档的另一段) 时重新挂载, 滚到新的位置
                body: (
                  <Suspense key={`${openDoc.id}:${from}-${to}`} fallback={<DocumentDetailSkeleton label={dict.documents.detail.loading} />}>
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
