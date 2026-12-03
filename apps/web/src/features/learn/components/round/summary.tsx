"use client";

/**
 * 一轮结束: "What you picked up". 不是成绩单 (2026-12-02 定稿 E2, 和手机 app/practice.tsx 一样):
 *   结果卡 (薄荷绿方块): 练的是一节时档位怎么变了 (在学 → 熟悉) + 下一档的门槛; 不是一节时说弄清楚几点 / 自适应一轮的目标
 *   收获清单: 弄清楚了什么 (绿色对勾), 哪里值得再看看 (黄色, 带原文)
 *   下一步是彩色方块: 下一节 (紫, 4★; 从报告开的一轮是「看更新后的报告」) / 去问问没弄清的 (黄) / 再来一轮 (虚线)
 * 规则在 core: roundOutcome (结果卡), nextAfter (下一节).
 * 全对通关时先弹一张庆祝卡 (彩蛋: 随机一段 Folio 动图 + 一句俏皮话), 点按钮或关掉再看收获.
 * 这一轮达成了里程碑 (round.milestone): 彩蛋之后再弹一张, 头图就是分享卡本身 (docs/ideas/learn/milestone-share.md).
 */

import { StarGlyph } from "@/components/illustrations/star";
import Link from "next/link";
import { useState } from "react";
import { type Celebration, goalsResult, isPerfectRound, milestoneText, pickCelebration, roundOutcome, type RoundOutcome } from "@askfolio/core/learn";
import { AskArt, FolioFaceArt, LearnArt } from "@/components/illustrations/scenes";
import { KbTabLink } from "@/components/layout/kb-nav";
import { useT } from "@/components/layout/locale-provider";
import { Button, buttonClasses } from "@/components/ui/button";
import { ArrowRightIcon } from "@/components/ui/icons";
import { StarCostMark } from "../star-cost";
import { Dialog } from "@/components/ui/dialog";
import { SourceChip } from "@/components/markdown/source-chip";
import type { LearnMilestone, LearnRound } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { ResultMark, StatePill } from "../parts";
import type { Scope } from "@askfolio/core/learn/scope";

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
  /** 下一步练什么 (core 的 nextAfter: 同一份文档里下一节还没熟的, 否则混合练习); 没有就不显示 */
  next?: { scope: Scope; start: () => void };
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
  const outcome = roundOutcome(scope.level === "section" ? before : null, scope.level === "section" ? after : null);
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
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl tracking-[-0.02em] text-ink">{t.summary.title}</h2>
        <Button variant="ghost" size="sm" onClick={onDone}>
          {t.summary.done}
        </Button>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]">
        <ResultCard scope={scope} round={round} outcome={outcome} />
        {/* 先列弄清楚的 (收获一句话), 再列值得再看的 (带原文出处) */}
        <ul className="space-y-2">
          {summary.understood.map((takeaway, i) => (
            <li key={`ok-${i}`} className="flex gap-3 rounded-xl border border-line bg-surface px-4 py-3">
              <ResultMark right />
              <p className="min-w-0 text-base text-ink">{takeaway}</p>
            </li>
          ))}
          {summary.review.map((item) => (
            <li key={item.question.id} className="flex gap-3 rounded-xl border border-line bg-surface px-4 py-3">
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
      </div>

      {/* 下一步: 彩色方块. 从报告开的一轮: 练完已经生成了新报告, 主方块是去看它 (再开一轮要从新报告开) */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_10rem]">
        {round.mode === "adaptive" ? (
          <Link href={routes.knowledgeBaseReport(round.kb_id)} className={`${TILE} bg-tile-lilac`}>
            <TileText eyebrow={t.summary.reportTile} title={t.summary.seeReport} />
            <TileGo />
            <LearnArt className="pointer-events-none absolute -right-3 -bottom-3 w-32" />
          </Link>
        ) : (
          next && (
            <button type="button" onClick={next.start} className={`${TILE} bg-tile-lilac text-left`}>
              <TileText eyebrow={next.scope.level === "mixed" ? t.summary.mixedTile : t.summary.nextTile} title={next.scope.level === "mixed" ? t.summary.mixed : next.scope.name} />
              <TileGo cost />
              <LearnArt className="pointer-events-none absolute -right-3 -bottom-3 w-32" />
            </button>
          )
        )}
        {missed.length > 0 && (
          <KbTabLink href={askAbout(t.ask.explainMore(missed[0].takeaway))} className={`${TILE} bg-tile-butter`}>
            <TileText eyebrow={t.summary.askTile} title={t.summary.askGo} />
            <TileGo />
            <AskArt className="pointer-events-none absolute -right-3 -bottom-3 w-32" />
          </KbTabLink>
        )}
        {round.mode !== "adaptive" && (
          <button
            type="button"
            onClick={onAgain}
            className="flex h-32 flex-col items-center justify-center gap-1 rounded-3xl border border-dashed border-line-strong text-base text-ink transition hover:border-brand/50 hover:bg-brand-wash focus-ring"
          >
            {t.summary.again}
            <span className="text-sm text-graphite">
              <StarCostMark />
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

const TILE = "group relative block h-32 overflow-hidden rounded-3xl p-5 text-art-ink transition focus-ring";

function TileText({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <>
      <p className="text-xs text-art-ink/60">{eyebrow}</p>
      <p className="mt-1 max-w-[60%] truncate text-xl">{title}</p>
    </>
  );
}

/** 方块左下角的黑色圆箭头 (开新的一轮再标几颗星星) */
function TileGo({ cost = false }: { cost?: boolean }) {
  return (
    <span className="absolute bottom-4 left-5 flex items-center gap-2">
      <span className="grid size-9 place-items-center rounded-full bg-art-ink text-white transition-transform group-hover:translate-x-0.5">
        <ArrowRightIcon className="size-4" />
      </span>
      {cost && (
        <span className="inline-flex h-6 items-center rounded-full bg-surface pr-2 pl-0.5 text-ink">
          <StarCostMark />
        </span>
      )}
    </span>
  );
}

/** 结果卡 (薄荷绿方块): 档位变化是主角; 规则在 core 的 roundOutcome */
function ResultCard({ scope, round, outcome }: { scope: Scope; round: LearnRound; outcome: RoundOutcome }) {
  const t = useT().learn;
  const r = t.summary.result;
  const summary = round.summary ?? { understood: [], review: [] };
  const goals = round.mode === "adaptive" ? goalsResult(round.goals) : null;
  const headline =
    outcome.kind === "up"
      ? r.up
      : outcome.kind === "same"
        ? r.same(t.states[outcome.after])
        : outcome.kind === "down"
          ? r.down
          : outcome.kind === "now"
            ? r.now(t.states[outcome.after])
            : r.none;
  const sub =
    outcome.kind !== "none"
      ? r.next[outcome.next]
      : goals
        ? `${t.summary.goals(goals.known, goals.total)}${goals.later.length ? t.summary.goalsLater(goals.later.join(" · ")) : ""}`
        : r.counts(summary.understood.length, summary.review.length);
  return (
    <div className="relative min-h-44 overflow-hidden rounded-3xl bg-tile-mint p-5 text-art-ink">
      <p className="max-w-[75%] truncate text-xs text-art-ink/60">{t.summary.roundDone(scope.name)}</p>
      {(outcome.kind === "up" || outcome.kind === "same" || outcome.kind === "down") && (
        <p className="mt-3 flex items-center gap-2 text-sm">
          <StatePill state={outcome.before} />→<StatePill state={outcome.after} />
        </p>
      )}
      {outcome.kind === "now" && (
        <p className="mt-3">
          <StatePill state={outcome.after} />
        </p>
      )}
      <p className="mt-3 max-w-[70%] text-2xl tracking-[-0.01em] text-balance">{headline}</p>
      <p className="mt-1 max-w-[70%] text-sm text-art-ink/65">{sub}</p>
      <FolioFaceArt mood={outcome.kind === "up" || outcome.kind === "now" ? "wow" : "happy"} color="mint" className="pointer-events-none absolute -right-2 -bottom-3 w-24" />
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
  const { title, line } = shown ? milestoneText(shown, t) : { title: "", line: "" };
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

