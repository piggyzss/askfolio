/**
 * 一个知识库的学习报告 (桌面 App 里也是这一页; 手机端 apps/mobile/app/report.tsx 同一个样子): 最近一份 + 「生成 / 重新生成」.
 *   上面品牌紫海报 (2026-12-02 定稿 D3): 小字「知识库 · 生成于哪天」+ 大字一句结论 + 右上角半透明胶囊「生成 / 重新生成」, 右边一叠报告纸 + Folio
 *   下面 ReportView: 三个数字、奶油黄「按这份报告练一轮」方块 (定稿 D1)、点评、每一节在哪一档…
 * 报告是手动生成的快照 (后端 app/modules/learn/services/report.py): 打开这一页只读最近一份, 不会自动生成 (生成要调模型).
 * 从知识库标题旁的「学习报告」进来.
 */

import { LearnArt, ReportArt } from "@/components/illustrations/scenes";
import { BackLink } from "@/components/ui/back-link";
import { EmptyState } from "@/components/ui/empty-state";
import { getFeatures } from "@/lib/features";
import { getKnowledgeBase, getLatestReport, getStars } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { desktopPlatform } from "@/lib/desktop-server";
import { getLocale, getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { isApiError, ErrorCode } from "@askfolio/core/api";
import { formatDate } from "@askfolio/core/format";
import { reportHeadline } from "@askfolio/core/learn";
import { GenerateButton } from "@/features/learn/components/report/report-generate";
import { LearnLocked } from "@/features/learn/components/learn-locked";
import { ReportView } from "@/features/learn/components/report/report-view";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [kb, report] = await loadPage(Promise.all([getKnowledgeBase(id), latestOrLocked(id)]), routes.knowledgeBaseReport(id));
  const [t, locale, desktop] = await Promise.all([getT(), getLocale(), desktopPlatform()]);
  const r = t.learn.report;
  const latest = report === LOCKED ? null : report;
  // 星星 (features.stars): 「按这份报告练一轮」上标「几颗」; 没开或取不到就不标
  const starCost = latest && (await getFeatures()).stars ? ((await getStars().catch(() => null))?.costs.learn ?? null) : null;
  const { text: headline, gained } = latest ? reportHeadline(latest, r.headline) : { text: r.title, gained: 0 };
  const eyebrow = [kb.name, latest ? r.generatedAt(formatDate(latest.created_at, locale)) : r.title].join(" · ");

  return (
    <>
      <BackLink href={routes.knowledgeBase(id)}>{kb.name}</BackLink>
      {/* 品牌紫海报: 字在左半边, 插画压在右下角 */}
      <section className={`${desktop ? "" : "mt-5"} relative min-h-56 animate-rise overflow-hidden rounded-3xl bg-brand px-6 pt-5 pb-7 text-on-fill md:min-h-64 md:px-9 md:pt-7`}>
        <div className="flex items-start justify-between gap-4">
          <p className="min-w-0 truncate pt-2 text-xs text-on-fill/75">{eyebrow}</p>
          {report !== LOCKED && <GenerateButton kbId={id} again={Boolean(report)} />}
        </div>
        <h1 className="mt-4 max-w-[60%] text-2xl sm:text-[1.75rem] leading-tight font-normal tracking-[-0.02em] text-balance md:max-w-[55%] md:text-4xl">{headline}</h1>
        <p className="mt-3 hidden max-w-[50%] text-sm text-on-fill/75 sm:block">{r.description}</p>
        <ReportArt mood={gained > 0 ? "wow" : "happy"} className="pointer-events-none absolute right-4 -bottom-2 w-36 sm:right-8 sm:w-48 md:right-12 md:w-56" />
      </section>
      <div className="mt-6">
        {report === LOCKED ? (
          <LearnLocked redirectTo={routes.knowledgeBaseReport(id)} />
        ) : report ? (
          <ReportView report={report} starCost={starCost} />
        ) : (
          <EmptyState art={<LearnArt className="w-40" mood="wow" />}>{r.none}</EmptyState>
        )}
      </div>
    </>
  );
}

// 学习报告属于 Learn: 网页版只给 App 用户 (LearnLocked). 其他错误照常交给 loadPage
const LOCKED = "locked" as const;

async function latestOrLocked(kbId: string) {
  try {
    return await getLatestReport(kbId);
  } catch (e) {
    if (isApiError(e, ErrorCode.LEARN_REQUIRES_APP)) return LOCKED;
    throw e;
  }
}
