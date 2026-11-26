/**
 * 知识点图谱 (GraphRAG): 这个知识库的关键概念和它们之间的关系. 组件 features/knowledge-base/components/concept-map.tsx.
 * 能读这个知识库就能看; 只有主人能生成. 从知识库标题旁的「知识点图谱」进来.
 */

import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ConceptMap } from "@/features/knowledge-base/components/concept-map";
import { getGraph, getKnowledgeBase } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { isOwner } from "@/lib/auth/session";
import { desktopPlatform } from "@/lib/desktop-server";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

export default async function GraphPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [kb, graph] = await loadPage(Promise.all([getKnowledgeBase(id), getGraph(id)]), routes.knowledgeBaseGraph(id));
  const [dict, desktop, owner] = await Promise.all([getT(), desktopPlatform(), isOwner(kb)]);
  const t = dict.kb.graph;

  return (
    <>
      <BackLink href={routes.knowledgeBase(id)}>{kb.name}</BackLink>
      <section className={`${desktop ? "" : "mt-5"} animate-rise`}>
        <PageHeader compact eyebrow={kb.name} title={t.title} description={t.description} />
      </section>
      <div className="mt-8">
        <ConceptMap kbId={id} graph={graph} owner={owner} />
      </div>
    </>
  );
}
