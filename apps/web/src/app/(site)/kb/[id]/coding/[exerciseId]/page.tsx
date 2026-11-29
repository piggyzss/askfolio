/**
 * 一道编程题: 题目、例子、写代码、在沙箱里跑测试 (features/learn/components/coding/coding.tsx).
 */

import { notFound } from "next/navigation";
import { getFeatures } from "@/lib/features";
import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { CodingStart, CodingWorkspace } from "@/features/learn/components/coding/coding";
import { getCodingExercise } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { desktopPlatform } from "@/lib/desktop-server";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

export default async function CodingExercisePage({ params }: { params: Promise<{ id: string; exerciseId: string }> }) {
  // 还没上线 (lib/features.ts): 线上直接打开也是 404
  if (!(await getFeatures()).more_ways) notFound();
  const { id, exerciseId } = await params;
  const exercise = await loadPage(getCodingExercise(exerciseId), routes.codingExercise(id, exerciseId));
  const [dict, desktop] = await Promise.all([getT(), desktopPlatform()]);
  const t = dict.learn.coding;
  return (
    <>
      <BackLink href={routes.knowledgeBase(id)}>{t.title}</BackLink>
      <section className={`${desktop ? "" : "mt-5"} animate-rise`}>
        <PageHeader compact eyebrow={t.title} title={exercise.title} />
      </section>
      <div className="mt-8 max-w-3xl space-y-8">
        <CodingWorkspace exercise={exercise} />
        <CodingStart kbId={id} label={t.another} secondary />
      </div>
    </>
  );
}
