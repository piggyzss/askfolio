"use client";

/**
 * 一轮结束: "What you picked up". 不是成绩单 -
 * 列出这一轮弄清楚了什么 (绿色对勾), 哪里值得再看看 (黄色, 带原文), 主题的软状态怎么变了, 再给几个下一步.
 * 全对通关时先弹一张庆祝卡 (彩蛋: 随机一段 Folio 动图 + 一句俏皮话), 点按钮或关掉再看收获.
 * 这一轮达成了里程碑 (round.milestone): 彩蛋之后再弹一张, 头图就是分享卡本身 (docs/ideas/learn/milestone-share.md).
 */

import { StarGlyph } from "@/components/illustrations/star";
import Link from "next/link";
import { useState } from "react";
import { isPerfectRound, pickCelebration, type Celebration } from "@askfolio/core/learn";
import { LearnArt } from "@/components/illustrations/scenes";
import { KbTabLink } from "@/components/layout/kb-nav";
import { useT } from "@/components/layout/locale-provider";
import { Button, buttonClasses } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { SourceChip } from "@/components/markdown/source-chip";
import type { LearnMilestone, LearnRound } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { ResultMark, StatePill } from "../parts";
import type { Scope } from "../../utils/scope";

export function Summary({
  scope,
  round,
  next,
  askAbout,
  onAgain,
  onDone,
}: {
  scope: Scope;
  /** 做完的这一轮 (后端的收获在 round.summary 里: 弄清楚的, 值得再看的) */
  round: LearnRound;
  /** 下一步练什么 (同一份文档里下一节还没熟的, 或者推荐里的); 没有就不显示 */
  next?: { label: string; start: () => void };
  askAbout: (text: string) => string;
  onAgain: () => void;
  /** 结束: 回到进来的地方 (首页或文档视图) */
  onDone: () => void;
}) {
  const t = useT().learn;
  const summary = round.summary ?? { right: 0, total: 0, understood: [], review: [] };
  // 只练一节时才有 "软状态变化": 之后是哪一档由后端按这一轮的正确率算好 (section_state); 练整份文档或混合时没有
  const before = scope.state;
  const after = round.summary?.section_state ?? undefined;
  const missed = summary.review;
  // 彩蛋只在做完的这一刻弹一次 (收获页挂载时), 场景挑定了就不变
  const [scene] = useState<Celebration>(() => pickCelebration());
  const [celebrating, setCelebrating] = useState(() => isPerfectRound(round.summary));
  const [milestoneSeen, setMilestoneSeen] = useState(false);
  const milestone = !celebrating && !milestoneSeen ? (round.milestone ?? null) : null;

  return (
    <div className="p-4 md:p-6">
      <Dialog
        open={celebrating}
        onClose={() => setCelebrating(false)}
        title={t.celebrate.title}
        description={t.celebrate.lines[scene]}
        closable={false}
        art={<CelebrationArt scene={scene} eyebrow={t.celebrate.score(summary.total, scope.name)} alt={t.celebrate.alt} />}
      >
        <div className="flex justify-center">
          <Button onClick={() => setCelebrating(false)}>{t.celebrate.cta}</Button>
        </div>
      </Dialog>
      <MilestoneDialog milestone={milestone} onClose={() => setMilestoneSeen(true)} />
      <header className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        <LearnArt mood="wow" className="w-36 shrink-0" />
        <div>
          <p className="font-mono text-xs text-brand">{t.summary.roundDone(scope.name)}</p>
          <h2 className="mt-1 text-2xl tracking-[-0.02em] text-ink">{t.summary.title}</h2>
          {round.mode === "adaptive" && <GoalsResult round={round} />}
          {before && after && after !== before && (
            <p className="mt-2 flex items-center justify-center gap-2 text-sm text-graphite sm:justify-start">
              <StatePill state={before} />→<StatePill state={after} />
            </p>
          )}
        </div>
      </header>

      {/* 先列弄清楚的 (收获一句话), 再列值得再看的 (带原文出处) */}
      <ul className="mt-5 space-y-2">
        {summary.understood.map((takeaway, i) => (
          <li key={`ok-${i}`} className="flex gap-3 rounded-xl border border-line px-4 py-3">
            <ResultMark right />
            <p className="min-w-0 text-base text-ink">{takeaway}</p>
          </li>
        ))}
        {summary.review.map((item) => (
          <li key={item.question.id} className="flex gap-3 rounded-xl border border-line px-4 py-3">
            <ResultMark right={false} />
            <div className="min-w-0">
              <p className="text-base text-ink">
                <span className="text-graphite">{t.summary.worthAnotherLook}</span>
                {item.takeaway}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {item.sources.map((s, i) => (
                  <SourceChip key={s.name + i} index={i + 1} name={s.name} />
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* 下一步: 接着学 (主按钮) / 下一节或混合 / 去问一问 (带着没弄清的那一点); 最右边 Done 回到进来的地方 */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {/* 从报告开的一轮: 练完已经生成了新报告, 下一步是去看它 (再开一轮要从新报告开) */}
        {round.mode === "adaptive" ? (
          <Link href={routes.knowledgeBaseReport(round.kb_id)} className={buttonClasses("primary", "sm")}>
            {t.summary.seeReport}
          </Link>
        ) : (
          <Button size="sm" onClick={onAgain}>
            {t.summary.keepGoing}
          </Button>
        )}
        {next && (
          <Button variant="secondary" size="sm" onClick={next.start}>
            {next.label}
          </Button>
        )}
        {missed.length > 0 && (
          <KbTabLink href={askAbout(t.ask.explainMore(missed[0].takeaway))} className={buttonClasses("secondary", "sm")}>
            {t.summary.askMissed}
          </KbTabLink>
        )}
        <Button variant="ghost" size="sm" onClick={onDone} className="sm:ml-auto">
          {t.summary.done}
        </Button>
      </div>
    </div>
  );
}

/** 庆祝卡的头图: Folio 动图 (4:3, 圆角) + 下面一行等宽小字「10 / 10 · 节名」 */
function CelebrationArt({ scene, eyebrow, alt }: { scene: Celebration; eyebrow: string; alt: string }) {
  return (
    <div className="w-full">
      {/* 动图就是一个静态文件, 不需要 next/image 的缩放 */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/assets/celebrate/${scene}.gif`} alt={alt} width={480} height={360} className="aspect-4/3 w-full rounded-2xl object-cover" />
      <p className="mt-4 text-center font-mono text-xs text-brand">{eyebrow}</p>
    </div>
  );
}

/** 里程碑: 头图是分享卡 (网页画的 PNG, 微微歪着), 下面分享 / 下载 + 继续 */
function MilestoneDialog({ milestone, onClose }: { milestone: LearnMilestone | null; onClose: () => void }) {
  const dict = useT();
  const t = dict.learn.milestone;
  const shown = milestone;
  const title = !shown
    ? ""
    : shown.kind === "answers"
      ? t.title.answers(shown.count)
      : shown.kind === "days"
        ? t.title.days(shown.count)
        : t.title.document(shown.document_title ?? null);
  const line = !shown
    ? ""
    : shown.kind === "answers"
      ? t.line.answers(shown.stats.sections_mastered)
      : shown.kind === "days"
        ? t.line.days
        : t.line.document(shown.count);
  const url = shown?.share_url ?? null;
  // 能用系统分享 (手机浏览器) 就分享链接, 不能 (大多数电脑) 就下载图片
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    <Dialog
      open={shown !== null}
      onClose={onClose}
      title={title}
      description={line}
      closable={false}
      art={
        url ? (
          <div className="flex justify-center py-2">
            {/* 卡片是后端签名、网页画好的 PNG, 不需要 next/image 的缩放 */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={t.alt} width={1080} height={1350} className="w-56 -rotate-3 rounded-2xl shadow-composer" />
          </div>
        ) : undefined
      }
    >
      <div className="flex flex-col items-center gap-2">
        {/* 开着星星: 达成送的星星 (只在这里说, 分享卡上不印: 星星是额度, 不是成绩) */}
        {shown && shown.reward > 0 && (
          <p className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-cream px-3 py-1 text-sm font-medium text-state-mastered">
            <StarGlyph className="size-4" />
            {dict.stars.reward(shown.reward)}
          </p>
        )}
        {url &&
          (canShare ? (
            <Button onClick={() => void navigator.share({ url }).catch(() => undefined)}>{t.share}</Button>
          ) : (
            <a href={url} download="askfolio-milestone.png" className={buttonClasses("primary")}>
              {t.download}
            </a>
          ))}
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t.continue}
        </Button>
      </div>
    </Dialog>
  );
}

/** 自适应的一轮: 目标练熟了几个, 哪些下次再看 (新报告的入口是下面的主按钮) */
function GoalsResult({ round }: { round: LearnRound }) {
  const t = useT().learn.summary;
  const known = round.goals.filter((g) => g.status === "known").length;
  const later = round.goals.filter((g) => g.status !== "known").map((g) => g.title);
  return (
    <p className="mt-2 text-sm text-graphite">
      <span className="text-ink">{t.goals(known, round.goals.length)}</span>
      {later.length > 0 && t.goalsLater(later.join(" · "))}
    </p>
  );
}
