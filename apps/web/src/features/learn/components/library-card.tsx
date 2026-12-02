"use client";

/**
 * 首页「你的知识库」的卡片 (2026-12-02 作者选定: 方案 A + 方案 B 的文件名标签 + 方案 C 的统计行). 和 Learn 文档卡同一种手法:
 *   右上角一块斜着的淡色色块, 上面站着同色的 Folio (表情跟着整个知识库学到哪了: 没开始平静, 学着微笑, 全是金星惊喜)
 *   名字 + 描述 → 一个胶囊说下一步 (接着做 · 2/10 / 下一节：某某 / 都学会了 / 还没开始 / 还没有文档, 一直有)
 *   → 前两个文件名的小标签 (多的写 +N; 在胶囊下面, 那里已经过了右上角的色块, 能用整张卡的宽度) → 贴底一行: 几份文档 · 几节在学 · 几节待巩固 · 几颗金星 (0 的不写) → 分段进度条
 * learn 是这个知识库的 Learn 总览 (GET /knowledge-bases/{id}/learn); 拿不到时 (网页上的 Learn 只给 App 用户) 是 null:
 * 胶囊按有没有文档写「还没开始 / 还没有文档」, 底部只有文档数, 进度条是空的. files 是文件名 (新的在前).
 */

import Link from "next/link";
import type { KnowledgeBase, LearnOverview } from "@askfolio/core/api";
import { documentState, fromOverview, nextUp, type Section, type SectionState } from "@askfolio/core/learn";
import { FolioFaceArt } from "@/components/illustrations/scenes";
import type { ArtColor, Mood } from "@/components/illustrations/parts";
import { useT } from "@/components/layout/locale-provider";
import { Tag } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { SparkleIcon } from "@/components/ui/icons";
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

const MAX_FILES = 2;
const MAX_HIDDEN = 8;

function HiddenFiles({ names, rest }: { names: string[]; rest: number }) {
  const t = useT().learn.libraryCard;
  return (
    <span className="block">
      {names.map((n) => (
        <span key={n} className="block truncate font-mono">
          {n}
        </span>
      ))}
      {rest > 0 && <span className="mt-1 block opacity-70">{t.moreFiles(rest)}</span>}
    </span>
  );
}

const count = (sections: Section[], state: SectionState) => sections.filter((s) => s.state === state).length;

export function LibraryProgressCard({
  kb,
  learn,
  files = [],
}: {
  kb: Pick<KnowledgeBase, "id" | "name" | "description" | "document_count">;
  learn: LearnOverview | null;
  files?: string[];
}) {
  const dict = useT();
  const t = dict.learn.libraryCard;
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
    // 金星只写数字 (★ 2), 读屏念完整的「2 颗金星」
    { key: "star", n: count(sections, "star"), text: (n: number) => <><span aria-hidden="true">{n}</span><span className="sr-only">{t.stars(n)}</span></>, cls: "text-state-star", mark: <SparkleIcon className="size-3" /> },
  ].filter((s) => s.n > 0);
  const shown = files.slice(0, MAX_FILES);
  const more = kb.document_count - shown.length;
  const hidden = files.slice(MAX_FILES, MAX_FILES + MAX_HIDDEN);

  return (
    <Link
      href={routes.knowledgeBase(kb.id)}
      className="group group/folio relative flex h-full w-full flex-col rounded-2xl border border-line bg-surface-soft p-5 shadow-card transition-colors duration-200 hover:border-brand/50 hover:bg-brand-wash-soft focus-ring"
    >
      {/* 色块斜着伸出卡片, 只裁这一层 (不裁整张卡: 文件名 +N 的悬停提示要能伸出卡片) */}
      <span aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-2xl">
        <span className={`absolute -top-3 -right-4 size-36 -rotate-[14deg] rounded-3xl ${BLOB[color]}`} />
        <span className="absolute top-4 right-6 rotate-[8deg] transition-transform duration-300 group-hover:-translate-y-1">
          <FolioFaceArt mood={moodOf(sections)} color={color} pale className="w-16" />
        </span>
        {allStars && <SparkleIcon className="absolute top-3 right-4 size-4 text-state-star" />}
      </span>

      <span className="relative block max-w-[64%]">
        <span className="block truncate text-lg font-medium tracking-[-0.01em] text-ink">{kb.name}</span>
        {kb.description && <span className="mt-0.5 line-clamp-2 text-sm leading-5 text-graphite">{kb.description}</span>}
      </span>

      <span className="relative mt-4 flex items-center">
        <Pill className="max-w-full border-line bg-surface text-ink">
          <span className="truncate">{status}</span>
        </Pill>
      </span>

      {shown.length > 0 && (
        <span className="relative mt-3 flex gap-1.5">
          {shown.map((f) => (
            <Tag key={f} className="min-w-0 truncate">
              {f}
            </Tag>
          ))}
          {more > 0 && (
            // 悬停 +N: 列出没显示的文件名 (最多 MAX_HIDDEN 个, 再多写「还有 N 份」)
            <Tooltip wide placement="bottom-end" className="shrink-0" content={<HiddenFiles names={hidden} rest={more - hidden.length} />}>
              <Tag>{t.more(more)}</Tag>
            </Tooltip>
          )}
        </span>
      )}

      {/* 统计行 + 进度条贴着卡片底部: 同一行卡片的进度条对齐 */}
      <span className="relative mt-auto block pt-5">
        <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px]">
          <span className="tabular-nums">
            <span className="text-ink">{kb.document_count}</span> <span className="text-graphite">{t.docsWord(kb.document_count)}</span>
          </span>
          {stats.map((s) => (
            <span key={s.key} className={`inline-flex items-center gap-1.5 tabular-nums ${s.cls}`}>
              {s.mark}
              {s.text(s.n)}
            </span>
          ))}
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
