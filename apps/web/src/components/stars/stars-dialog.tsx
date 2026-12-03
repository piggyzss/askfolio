"use client";

/**
 * 网页的星星弹窗 (2026-12-02 定稿: V3 宽弹窗两栏 + P2 紫色圆环, 圆环用薰衣草紫 art-lilac-deep).
 * 内容和手机的星星抽屉 (apps/mobile/src/features/stars/sheet.tsx) 一样: 我的星星 / 怎么花 / 怎么多拿; 网页买不了加油包,
 * 最下面换成「在 iPhone App 里每天送 20 颗」.
 *
 * 方块上的东西两种模式都用浅色 (和手机的 onTile 一样): 字是 art-ink, 小卡是色板的 paper-50 (不跟着深色模式变).
 *   左栏 (奶油黄)  大圆环 = 今天送的还剩多少 (0 点回满), 中间是一共能花几颗 + 「今天送的 6/10」小胶囊; 下面奖励 / 购买两张小卡
 *   左栏 (用完了)  淡紫的夜, 星星睡着了 + 「今天的星星用完了」+ 倒计时 (发问 / 开练习时星星不够也直接弹它)
 *   右栏           怎么花 (问一次 / 练一轮 / 拍照) · 怎么多拿 (下一个答题、天数里程碑, 练熟一份资料) · App 提示
 *
 * 打开的地方: 右上角的星星胶囊 (快用完时才出现)、设置页的星星卡、星星不够时 (学习页、提问页).
 * 数据在打开时取 (load 由 app/(site)/layout.tsx 交进来: 余额 + 下一个里程碑).
 */

import { spendable, type StarBalance, untilRefill } from "@askfolio/core/stars";
import type { components } from "@askfolio/core/api";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Medal, StarArt, StarGlyph } from "@/components/illustrations/star";
import { SparkleMark } from "@/components/illustrations/scenes";
import { useT } from "@/components/layout/locale-provider";
import { Dialog } from "@/components/ui/dialog";
import { BookIcon, CameraIcon, ChatIcon, ClockIcon, PhoneIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import type { ActionResult } from "@/lib/action-result";
import { APP_STORE_URL } from "@/lib/marketing";

type Next = components["schemas"]["LearnMilestoneNext"];
export type StarsData = { balance: StarBalance; next: Next[] };

type Open = (needed?: number) => void;
const Ctx = createContext<Open>(() => {});

/** 打开星星弹窗; needed: 这一下要几颗 (星星不够时) */
export function useStarsDialog(): Open {
  return useContext(Ctx);
}

export function StarsDialogProvider({ load, children }: { load: () => Promise<ActionResult<StarsData>>; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [needed, setNeeded] = useState<number | undefined>(undefined);
  const [data, setData] = useState<StarsData | null>(null);
  const show = useCallback<Open>(
    (n) => {
      setNeeded(n);
      setOpen(true);
      void load().then((r) => r.ok && setData(r.data));
    },
    [load],
  );
  const t = useT().stars;
  return (
    <Ctx.Provider value={show}>
      {children}
      <Dialog open={open} onClose={() => setOpen(false)} title={t.sheet.eyebrow} size="xl" bare>
        {data ? <Wallet data={data} needed={needed} onClose={() => setOpen(false)} /> : <Skeleton className="h-[34rem] w-full rounded-3xl" />}
      </Dialog>
    </Ctx.Provider>
  );
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function Wallet({ data: { balance, next }, needed, onClose }: { data: StarsData; needed?: number; onClose: () => void }) {
  const out = spendable(balance) === 0;
  return (
    <div className="flex flex-col md:flex-row">
      <div className={`relative overflow-hidden md:w-72 md:shrink-0 ${out ? "bg-tile-lilac" : "bg-tile-butter"}`}>
        {out ? <Resting balance={balance} needed={needed} /> : <Ring balance={balance} />}
      </div>
      <Right balance={balance} next={next} onClose={onClose} />
    </div>
  );
}

/** 左栏: 大圆环 (今天送的还剩多少) + 一共能花 + 奖励 / 购买 */
function Ring({ balance }: { balance: StarBalance }) {
  const t = useT().stars;
  const now = useNow();
  const left = untilRefill(balance.resets_at, now);
  const share = balance.daily_limit > 0 ? balance.daily_left / balance.daily_limit : 0;
  const r = 80;
  const c = 2 * Math.PI * r;
  return (
    <div className="p-6 text-art-ink">
      <p className="text-xs text-art-ink/60">{t.sheet.eyebrow}</p>
      <div className="relative mx-auto mt-3 size-[190px]">
        <svg viewBox="0 0 190 190" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="95" cy="95" r={r} fill="none" strokeWidth="14" className="stroke-art-ink/8" />
          <circle cx="95" cy="95" r={r} fill="none" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${c * share} ${c}`} className="stroke-art-lilac-deep transition-[stroke-dasharray] duration-500" />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="font-mono text-[2.75rem] leading-none tracking-tight tabular-nums">{spendable(balance)}</p>
          <p className="mt-1.5 text-xs text-art-ink/60">{t.web.total}</p>
          <p className="mt-2 rounded-full bg-art-lilac-deep/15 px-2.5 py-0.5 font-mono text-[11px] text-art-lilac-deep">{t.web.todayGift(balance.daily_left, balance.daily_limit)}</p>
        </div>
        <StarArt className="pointer-events-none absolute -top-5 -right-8 size-[72px] rotate-[16deg]" />
      </div>
      <p className="mt-3 text-center text-xs text-art-ink/70">{t.web.refill(left.hours, left.minutes)}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {[
          [t.web.rewarded, balance.rewarded],
          [t.web.bought, balance.bought],
        ].map(([label, n]) => (
          <div key={String(label)} className="rounded-xl bg-paper-50/80 px-3 py-2.5">
            <p className="text-xs text-art-ink/60">{label}</p>
            <p className="mt-0.5 font-mono text-xl tabular-nums">{n}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 左栏 (用完了): 淡紫的夜, 星星睡着了; 和手机的「星星在休息」一样 */
function Resting({ balance, needed }: { balance: StarBalance; needed?: number }) {
  const t = useT().stars;
  const left = untilRefill(balance.resets_at, useNow());
  return (
    <div className="flex h-full flex-col items-center p-6 text-center text-art-ink">
      <div className="relative mt-4 flex h-44 w-full items-center justify-center">
        <StarArt mood="sleep" className="size-36 -rotate-6" />
        <span className="absolute top-6 right-8 text-lg font-medium text-art-lilac-deep">z</span>
        <span className="absolute top-12 right-14 text-xs font-medium text-art-lilac-deep">z</span>
        <SparkleMark color="sky" className="absolute top-8 left-8 w-3" />
        <SparkleMark color="butter" className="absolute right-6 bottom-6 w-3.5" />
      </div>
      <p className="mt-2 text-lg font-medium">{t.out.title}</p>
      <p className="mt-1 text-sm text-art-ink/70">
        {needed ? `${t.out.needs(needed, 0)} ` : ""}
        {t.out.line(balance.daily_limit)}
      </p>
      <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-paper-50/80 px-3 py-1 font-mono text-xs">
        <ClockIcon className="size-3.5" />
        {t.out.countdown(left.hours, left.minutes)}
      </p>
    </div>
  );
}

/** 右栏: 怎么花 / 怎么多拿 / App 提示 */
function Right({ balance, next, onClose }: { balance: StarBalance; next: Next[]; onClose: () => void }) {
  const t = useT().stars;
  const s = t.sheet;
  const c = balance.costs;
  const spend = [
    { Icon: ChatIcon, tile: "bg-tile-sky", name: s.spend.ask.name, note: s.spend.ask.note, n: c.ask },
    { Icon: BookIcon, tile: "bg-tile-lilac", name: s.spend.learn.name, note: s.spend.learn.note, n: c.learn },
    { Icon: CameraIcon, tile: "bg-tile-mint", name: s.spend.photo.name, note: t.web.photoNote, n: c.photo },
  ];
  const steps = next.filter((n) => n.target !== null);
  return (
    <div className="min-w-0 flex-1 p-5 pt-12 md:pt-5 md:pr-14">
      <p className="text-xs text-graphite">{s.spendTitle}</p>
      <ul className="mt-2 divide-y divide-line rounded-2xl border border-line">
        {spend.map(({ Icon, tile, name, note, n }) => (
          <Row key={name} lead={<span className={`grid size-9 place-items-center rounded-xl text-art-ink ${tile}`}><Icon className="size-4" /></span>} title={name} note={note}>
            <span className="inline-flex items-center gap-1 font-mono text-sm text-ink">
              <StarGlyph className="size-3.5" />
              {n}
            </span>
          </Row>
        ))}
      </ul>
      <p className="mt-4 text-xs text-graphite">{s.earnTitle}</p>
      <ul className="mt-2 divide-y divide-line rounded-2xl border border-line">
        {steps.map((m) => (
          <Row
            key={m.kind}
            lead={<Progress value={m.current} target={m.target ?? 1} />}
            title={m.kind === "answers" ? s.earn.answers(m.target ?? 0) : s.earn.days(m.target ?? 0)}
            note={s.earn.toGo((m.target ?? 0) - m.current, m.kind === "answers" ? "answers" : "days")}
          >
            {m.reward > 0 && <Reward n={m.reward} />}
          </Row>
        ))}
        <Row lead={<span className="grid size-9 place-items-center"><Medal className="size-7" /></span>} title={s.earn.document} note={s.earn.documentNote}>
          {balance.rewards.document > 0 && <Reward n={balance.rewards.document} />}
        </Row>
      </ul>
      {/* 只用网页的人 (每天赠送比 App 用户少): 提示在 App 里每天更多、加油包也在 App 里 */}
      {balance.daily_limit < balance.app_daily_limit && (
      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-brand-wash-strong px-4 py-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-ink">
          <PhoneIcon className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink">{t.web.appTitle(balance.app_daily_limit)}</p>
          <p className="text-xs leading-relaxed text-graphite">{t.web.appBody(balance.daily_limit)}</p>
        </div>
        {APP_STORE_URL && (
          <a href={APP_STORE_URL} target="_blank" rel="noreferrer" onClick={onClose} className="shrink-0 rounded-full border border-line-strong bg-surface px-3.5 py-1.5 text-sm text-ink transition hover:border-brand/50 focus-ring">
            {t.web.download}
          </a>
        )}
      </div>
      )}
    </div>
  );
}

function Row({ lead, title, note, children }: { lead: React.ReactNode; title: string; note?: string; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-3.5 py-2.5">
      {lead}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{title}</p>
        {note && <p className="truncate text-xs text-graphite">{note}</p>}
      </div>
      {children}
    </li>
  );
}

function Reward({ n }: { n: number }) {
  return <span className="rounded-full border border-state-mastered-line bg-state-mastered-wash px-2 py-0.5 font-mono text-xs text-state-mastered">+{n}</span>;
}

/** 里程碑进度的小圆环: 黄色走到哪, 中间写现在的数 (和手机的 Ring 一样) */
function Progress({ value, target }: { value: number; target: number }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative grid size-9 shrink-0 place-items-center">
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3.5" className="stroke-track" />
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${c * Math.min(1, value / target)} ${c}`} className="stroke-art-butter" />
      </svg>
      <span className="relative font-mono text-[10px] text-ink">{value}</span>
    </span>
  );
}
