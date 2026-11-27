/**
 * 一个知识库的学习报告 (桌面 App 里也是这一页): 最近一份 + 「生成 / 重新生成」.
 * 报告是手动生成的快照 (后端 app/modules/learn/services/report.py): 打开这一页只读最近一份, 不会自动生成 (生成要调模型).
 * 从知识库标题旁的「学习报告」进来.
 */

import { BackLink } from "@/components/ui/back-link";
import { EmptyState } from "@/components/ui/empty-state";
import { SparkleIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { getKnowledgeBase, getLatestReport } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { desktopPlatform } from "@/lib/desktop-server";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { isApiError, ErrorCode } from "@askfolio/core/api";
import { GenerateButton } from "@/features/learn/components/report/report-generate";
import { LearnLocked } from "@/features/learn/components/learn-locked";
import { ReportView } from "@/features/learn/components/report/report-view";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [kb, report] = await loadPage(Promise.all([getKnowledgeBase(id), latestOrLocked(id)]), routes.knowledgeBaseReport(id));
  const [t, desktop] = await Promise.all([getT(), desktopPlatform()]);
  const r = t.learn.report;

  return (
    <>
      <BackLink href={routes.knowledgeBase(id)}>{kb.name}</BackLink>
      <section className={`${desktop ? "" : "mt-5"} animate-rise`}>
        <PageHeader
          compact
          eyebrow={kb.name}
          title={r.title}
          description={r.description}
          actions={report !== LOCKED && <GenerateButton kbId={id} again={Boolean(report)} />}
        />
      </section>
      <div className="mt-8">
        {report === LOCKED ? (
          <LearnLocked redirectTo={routes.knowledgeBaseReport(id)} />
        ) : report ? (
          <ReportView report={report} />
        ) : (
          <EmptyState icon={<SparkleIcon className="size-5" />} title={r.title}>
            {r.none}
          </EmptyState>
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
