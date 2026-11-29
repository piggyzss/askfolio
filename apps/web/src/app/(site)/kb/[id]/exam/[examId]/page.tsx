/**
 * 一套模拟卷: 没交卷时作答 (计时), 交了卷看分数和每题解析 (组件 features/learn/components/exam/exam-paper.tsx).
 */

import { notFound } from "next/navigation";
import { getFeatures } from "@/lib/features";
import Link from "next/link";
import { BackLink } from "@/components/ui/back-link";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ExamPaper } from "@/features/learn/components/exam/exam-paper";
import { getExam } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { desktopPlatform } from "@/lib/desktop-server";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

export default async function ExamPage({ params }: { params: Promise<{ id: string; examId: string }> }) {
  // 还没上线 (lib/features.ts): 线上直接打开也是 404
  if (!(await getFeatures()).more_ways) notFound();
  const { id, examId } = await params;
  const exam = await loadPage(getExam(examId), routes.exam(id, examId));
  const [dict, desktop] = await Promise.all([getT(), desktopPlatform()]);
  const t = dict.learn.exam;

  return (
    <>
      <BackLink href={routes.knowledgeBaseExams(id)}>{t.title}</BackLink>
      <section className={`${desktop ? "" : "mt-5"} animate-rise`}>
        <PageHeader
          compact
          eyebrow={t.title}
          title={exam.title}
          description={t.duration(exam.minutes)}
          actions={
            exam.result && (
              <Link href={routes.knowledgeBaseExams(id)} className={buttonClasses("secondary", "sm")}>
                {t.newExam}
              </Link>
            )
          }
        />
      </section>
      <div className="mt-8">
        <ExamPaper exam={exam} />
      </div>
    </>
  );
}
