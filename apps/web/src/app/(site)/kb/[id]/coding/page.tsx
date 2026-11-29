/**
 * 编程练习的入口: 说明 + 「出一道题」(features/learn/components/coding/coding.tsx). 属于 Learn: 网页版只给 App 用户;
 * 门在后端 (出题时 403), 这里只做入口.
 */

import { notFound } from "next/navigation";
import { getFeatures } from "@/lib/features";
import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { CodingStart } from "@/features/learn/components/coding/coding";
import { getKnowledgeBase } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { desktopPlatform } from "@/lib/desktop-server";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

export default async function CodingPage({ params }: { params: Promise<{ id: string }> }) {
  // 还没上线 (lib/features.ts): 线上直接打开也是 404
  if (!(await getFeatures()).more_ways) notFound();
  const { id } = await params;
  const kb = await loadPage(getKnowledgeBase(id), routes.knowledgeBaseCoding(id));
  const [dict, desktop] = await Promise.all([getT(), desktopPlatform()]);
  const t = dict.learn.coding;
  return (
    <>
      <BackLink href={routes.knowledgeBase(id)}>{kb.name}</BackLink>
      <section className={`${desktop ? "" : "mt-5"} animate-rise`}>
        <PageHeader compact eyebrow={kb.name} title={t.title} description={t.description} />
      </section>
      <div className="mt-8">
        <CodingStart kbId={id} />
      </div>
    </>
  );
}
