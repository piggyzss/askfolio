/**
 * 模拟卷 (按样卷出题, docs/ideas/learn/exam-from-sample.md): 选样卷 → 确认格式 → 出卷; 下面是做过的卷子.
 * 属于 Learn: 网页版只给 App 用户 (LearnLocked). 从知识库标题旁的「模拟卷」进来.
 */

import { notFound } from "next/navigation";
import { getFeatures } from "@/lib/features";
import Link from "next/link";
import { BackLink } from "@/components/ui/back-link";
import { panelClasses } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { ExamSetup } from "@/features/learn/components/exam/exam-setup";
import { LearnLocked } from "@/features/learn/components/learn-locked";
import { getKnowledgeBase, listDocuments, listExams } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { desktopPlatform } from "@/lib/desktop-server";
import { getLocale, getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { formatDate } from "@askfolio/core/format";
import { ErrorCode, isApiError } from "@askfolio/core/api";

export default async function ExamsPage({ params }: { params: Promise<{ id: string }> }) {
  // 还没上线 (lib/features.ts): 线上直接打开也是 404
  if (!(await getFeatures()).more_ways) notFound();
  const { id } = await params;
  const [kb, docs, exams] = await loadPage(
    Promise.all([getKnowledgeBase(id), listDocuments(id), examsOrLocked(id)]),
    routes.knowledgeBaseExams(id),
  );
  const [dict, desktop, locale] = await Promise.all([getT(), desktopPlatform(), getLocale()]);
  const t = dict.learn.exam;
  const ready = docs.items.filter((d) => d.status === "ready").map((d) => ({ id: d.id, filename: d.filename }));

  return (
    <>
      <BackLink href={routes.knowledgeBase(id)}>{kb.name}</BackLink>
      <section className={`${desktop ? "" : "mt-5"} animate-rise`}>
        <PageHeader compact eyebrow={kb.name} title={t.title} description={t.description} />
      </section>
      <div className="mt-8">
        {exams === LOCKED ? (
          <LearnLocked redirectTo={routes.knowledgeBaseExams(id)} />
        ) : (
          <>
            <ExamSetup kbId={id} documents={ready} />
            {exams.length > 0 && (
              <section className="mt-14">
                <SectionHeader title={t.past} />
                <ul className={`${panelClasses} mt-5 divide-y divide-line overflow-hidden`}>
                  {exams.map((e) => (
                    <li key={e.id}>
                      <Link
                        href={routes.exam(id, e.id)}
                        className="flex items-center justify-between gap-3 px-5 py-4 transition hover:bg-brand-wash"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-base font-medium text-ink">{e.title}</span>
                          <span className="font-mono text-xs text-graphite">{formatDate(e.created_at, locale)}</span>
                        </span>
                        <span className="shrink-0 font-mono text-sm text-graphite">
                          {e.score == null ? t.notTaken : t.scoreOf(e.score, e.max_score)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}

const LOCKED = "locked" as const;

async function examsOrLocked(kbId: string) {
  try {
    return await listExams(kbId);
  } catch (e) {
    if (isApiError(e, ErrorCode.LEARN_REQUIRES_APP)) return LOCKED;
    throw e;
  }
}
