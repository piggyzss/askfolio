"use client";

/**
 * 首页「你的知识库」的卡片 (2026-12-02 作者选定: 方案 A 加上方案 C 的统计行). 和 Learn 文档卡同一种手法:
 *   右上角一块斜着的淡色色块, 上面站着同色的 Folio (表情跟着整个知识库学到哪了: 没开始平静, 学着微笑, 全是金星惊喜)
 *   名字 + 描述 → 一个胶囊说下一步 (接着做 · 2/10 / 下一节：某某 / 都学会了 / 还没开始 / 还没有文档, 一直有)
 *   → 一行统计: 几节在学 · 几节待巩固 · 几颗金星 (没有的不写) → 底部大号文档数 + 创建日期 (2026-12-02 方案 A) → 分段进度条
 * learn 是这个知识库的 Learn 总览 (GET /knowledge-bases/{id}/learn); 拿不到时 (网页上的 Learn 只给 App 用户) 是 null:
 * 胶囊按有没有文档写「还没开始 / 还没有文档」, 没有统计行, 进度条是空的.
 */

import Link from "next/link";
import type { KnowledgeBase, LearnOverview } from "@askfolio/core/api";
import { documentState, fromOverview, nextUp, type Section, type SectionState } from "@askfolio/core/learn";
import { FolioFaceArt } from "@/components/illustrations/scenes";
import type { ArtColor, Mood } from "@/components/illustrations/parts";
import { formatCalendarDate } from "@askfolio/core/format";
import { useLocale, useT } from "@/components/layout/locale-provider";
import { ArrowRightIcon, SparkleIcon } from "@/components/ui/icons";
import { Pill } from "@/components/ui/pill";
import { routes } from "@/lib/routes";
import { StateProgress } from "./parts";

// 颜色按名字挑 (同一个知识库每次一样). 色块和手机知识库卡片一样只用这个颜色的 16%, Folio 身体是 40% (pale):
// Folio 要比色块深一档才看得出来 (2026-12-02 作者指出黄色那张的色块 cream/70 和 Folio 几乎一样深)
const COLORS = ["lilac", "sky", "butter", "mint"] as const satisfies ArtColor[];
type CardColor = (typeof COLORS)[number];
const BLOB: Record<CardColor, string> = {
  lilac: "bg-art-lilac/16",
  sky: "bg-art-sky/16",
  butter: "bg-art-butter/16",
  mint: "bg-art-mint/16",
};

function colorOf(name: string): CardColor {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
}

function moodOf(sections: Section[]): Mood {
  if (sections.length && sections.every((s) => s.state === "star")) return "wow";
  return sections.some((s) => s.state !== "new") ? "happy" : "calm";
}

const count = (sections: Section[], state: SectionState) => sections.filter((s) => s.state === state).length;

export function LibraryProgressCard({
  kb,
  learn,
}: {
  kb: Pick<KnowledgeBase, "id" | "name" | "description" | "document_count" | "created_at">;
  learn: LearnOverview | null;
}) {
  const dict = useT();
  const t = dict.learn.libraryCard;
  const locale = useLocale();
  const color = colorOf(kb.name);
  const model = learn ? fromOverview(learn) : null;
  const sections = model?.documents.flatMap((d) => d.sections) ?? [];
  const allStars = sections.length > 0 && sections.every((s) => s.state === "star");

  // 下一步: 没做完的一轮 → 接着做; 否则第一个还没学会的节; 都会了 → 都学会了
  let status: string | null = null;
  if (model && sections.length) {
    // 和 Learn 首页同一条规则: 有没做完的一轮, 主角就是接着做
    const u = model.unfinished;
    const next = nextUp(model.documents, u);
    if (u) status = t.resume(u.answered, u.total);
    else if (sections.every((s) => s.state === "new")) status = t.notStarted;
    else if (next) status = t.nextUp(next.section.title);
    else if (model.documents.every((d) => ["familiar", "star"].includes(documentState(d)))) status = t.caughtUp;
  }
  // 状态胶囊一直有 (2026-12-02 方案 A: 卡片不显得空): 还没有学习数据时, 有文档写「还没开始」, 空的写「还没有文档」
  status ??= kb.document_count > 0 ? t.notStarted : t.empty;

  const stats = [
    { key: "learning", n: count(sections, "learning"), text: t.learning, cls: "text-state-learning", mark: <span className="size-1.5 rounded-full bg-current" /> },
    { key: "review", n: count(sections, "review"), text: t.review, cls: "text-state-review", mark: <span className="size-1.5 rounded-full bg-current" /> },
    { key: "star", n: count(sections, "star"), text: t.stars, cls: "text-state-star", mark: <SparkleIcon className="size-3" /> },
  ].filter((s) => s.n > 0);

  return (
    <Link
      href={routes.knowledgeBase(kb.id)}
      className="group group/folio relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface-soft p-5 shadow-card transition-colors duration-200 hover:border-brand/50 hover:bg-brand-wash-soft focus-ring"
    >
      <span aria-hidden="true" className={`absolute -top-3 -right-4 size-36 -rotate-[14deg] rounded-3xl ${BLOB[color]}`} />
      <span aria-hidden="true" className="absolute top-4 right-6 rotate-[8deg] transition-transform duration-300 group-hover:-translate-y-1">
        <FolioFaceArt mood={moodOf(sections)} color={color} pale className="w-16" />
      </span>
      {allStars && <SparkleIcon aria-hidden="true" className="absolute top-3 right-4 size-4 text-state-star" />}

      <span className="relative block max-w-[64%]">
        <span className="block truncate text-lg font-medium tracking-[-0.01em] text-ink">{kb.name}</span>
        {kb.description && <span className="mt-0.5 line-clamp-2 text-sm leading-5 text-graphite">{kb.description}</span>}
      </span>

      <span className="relative mt-4 flex items-center">
        <Pill className="max-w-full border-line bg-surface text-ink">
          <span className="truncate">{status}</span>
        </Pill>
      </span>
      {stats.length > 0 && (
        <span className="relative mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
          {stats.map((s) => (
            <span key={s.key} className={`inline-flex items-center gap-1.5 tabular-nums ${s.cls}`}>
              {s.mark}
              {s.text(s.n)}
            </span>
          ))}
        </span>
      )}

      {/* 大号文档数 + 创建日期 + 进度条贴着卡片底部: 同一行卡片的进度条对齐 */}
      <span className="relative mt-auto block pt-5">
        <span className="flex items-baseline gap-3">
          <span className="flex flex-1 items-baseline gap-1.5 text-sm text-graphite">
            <span className="text-xl leading-none font-medium tracking-[-0.01em] text-ink/70 tabular-nums">{kb.document_count}</span>
            {dict.kb.documentsWord(kb.document_count)}
          </span>
          <span className="font-mono text-xs text-graphite transition-transform duration-200 group-hover:-translate-x-6">{formatCalendarDate(kb.created_at, locale)}</span>
          <ArrowRightIcon className="absolute right-0 size-4 -translate-x-1 text-brand opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
        </span>
        {sections.length ? (
          <StateProgress sections={sections} className="mt-2.5 flex" />
        ) : (
          <span className="mt-2.5 block h-1.5 rounded-full bg-track" />
        )}
      </span>
    </Link>
  );
}
