/**
 * 间隔重复复习: 这个知识库今天到期的卡片 (以前答过的题, FSRS 排的期). 组件 features/learn/components/review/review-session.tsx.
 * 属于 Learn: 网页版只给 App 用户 (LearnLocked). 从首页「今天」进来.
 */

import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { LearnLocked } from "@/features/learn/components/learn-locked";
import { ReviewSession } from "@/features/learn/components/review/review-session";
import { getKnowledgeBase, getReviewDeck } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { desktopPlatform } from "@/lib/desktop-server";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { ErrorCode, isApiError } from "@askfolio/core/api";

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [kb, deck] = await loadPage(Promise.all([getKnowledgeBase(id), deckOrLocked(id)]), routes.knowledgeBaseReview(id));
  const [dict, desktop] = await Promise.all([getT(), desktopPlatform()]);
  const t = dict.learn.review;

  return (
    <>
      <BackLink href={routes.knowledgeBase(id)}>{kb.name}</BackLink>
      <section className={`${desktop ? "" : "mt-5"} animate-rise`}>
        <PageHeader compact eyebrow={kb.name} title={t.title} description={t.description} />
      </section>
      <div className="mt-8 max-w-2xl">
        {deck === LOCKED ? <LearnLocked redirectTo={routes.knowledgeBaseReview(id)} /> : <ReviewSession deck={deck} kbId={id} />}
      </div>
    </>
  );
}

const LOCKED = "locked" as const;

async function deckOrLocked(kbId: string) {
  try {
    return await getReviewDeck(kbId);
  } catch (e) {
    if (isApiError(e, ErrorCode.LEARN_REQUIRES_APP)) return LOCKED;
    throw e;
  }
}
