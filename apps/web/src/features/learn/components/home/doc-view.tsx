"use client";

/**
 * 文档页: 回答 "这份文档我学到哪了?" (Learn 首页点一份文档进来). 知识库 → 文档 → 章节 → 一轮.
 *
 *   顶上       "‹ All documents"; 文档图块 + 标题 + 进度一句话 (5 of 12 sections known · 3 need review)
 *              + 文字链接 "Practice whole document"; 一条细进度条
 *   Next up   页面的重点: 现在最该练哪一节. 规则只有两条 (model.ts 的 nextSection):
 *              有没做完的一轮 → 它 (按钮 "Continue · 2/10"); 否则按文档顺序第一个还没熟的节.
 *              都熟了 → 换成一句 "You know this document well"
 *   目录       全部章节按文档原来的顺序编号 (01, 02...), 像书的目录: 人记一份文档靠它的顺序, 不按状态分组.
 *              右上一个搜索框, 按章节名过滤, 命中的字标亮; 每行: 编号, 章节名, 状态胶囊, ›.
 *              点一行打开章节抽屉 (只看: 掌握得怎样, 答过的题); 悬停这一行 (浅紫底): 编号换成品牌紫小三角, 行末展开 "Practice" (做完过一轮的节是 "Try again", 没做完的是 "Continue")
 *              (没做完的那一节 "Continue · 2/10") 把状态往左挤, 点它开练. 手机上没有悬停, 开练在抽屉底部
 */

import { StarCostMark } from "../star-cost";
import { useState } from "react";
import { useLocale, useT } from "@/components/layout/locale-provider";
import { formatRelative } from "@askfolio/core/format";
import { Button, buttonClasses, mutedLinkClasses } from "@/components/ui/button";
import { ChevronLeftIcon, ChevronRightIcon, PlayIcon } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/input";
import { isKnown, type LearnDocument, nextSection, type Unfinished, unfinishedAt, progressText } from "@askfolio/core/learn";
import { documentScope, type Scope } from "../../utils/scope";
import { Highlight, ScopeTile, StartLabel, StatePill, StateProgress } from "../parts";
import { againLabel, continueLabel, sectionNumber } from "../../utils/text";

export function DocView({
  doc,
  unfinished,
  onBack,
  onStart,
  onPractice,
  onOpenSection,
}: {
  doc: LearnDocument;
  unfinished: Unfinished;
  onBack: () => void;
  /** 练整份文档 */
  onStart: (scope: Scope) => void;
  /** 练一节 (是没做完的那一轮就接着做) */
  onPractice: (sectionId: string) => void;
  /** 打开一节的章节抽屉 */
  onOpenSection: (sectionId: string) => void;
}) {
  const t = useT().learn;
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const rows = doc.sections.map((s, i) => ({ s, n: sectionNumber(i) })).filter(({ s }) => !q || s.title.toLowerCase().includes(q));
  const next = nextSection(doc, unfinished);
  const wholeDoc = documentScope(doc, t);

  return (
    <div className="p-4 md:p-6">
      <button
        type="button"
        onClick={onBack}
        className="group -ml-0.5 flex items-center gap-1 rounded-full text-sm text-graphite transition hover:text-ink focus-ring"
      >
        <ChevronLeftIcon className="size-3.5 transition-transform group-hover:-translate-x-0.5" />
        {t.docView.back}
      </button>

      <header className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <ScopeTile contentType={doc.contentType} size="lg" />
          <div className="min-w-0">
            <h2 className="truncate text-xl tracking-[-0.01em] text-ink">{doc.title}</h2>
            <p className="text-sm text-graphite">{progressText(doc.sections, t.progress)}</p>
          </div>
        </div>
        {/* 练整份文档: 次要入口, 文字链接 (页面的主按钮在下面的 Next up) */}
        <button type="button" onClick={() => onStart(wholeDoc)} className={`self-start text-sm sm:self-auto ${mutedLinkClasses}`}>
          {t.docView.practiceWhole}
        </button>
      </header>

      <StateProgress sections={doc.sections} className="mt-5 flex" />

      {/* Next up: 页面的重点. 主按钮在这里 (上面的 "Practice whole document" 是次要入口) */}
      <section className="mt-6 flex flex-col gap-3 rounded-2xl bg-brand-wash px-5 py-4 sm:flex-row sm:items-center">
        {next ? (
          <>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs text-brand">{next.resume ? t.docView.unfinished : t.docView.nextUp}</p>
              {/* 编号和下面目录里同一个 (01, 02...), 一眼对得上是哪一节 */}
              <p className="mt-1 truncate text-lg text-ink">
                <span className="mr-2 font-mono text-base text-graphite">{sectionNumber(doc.sections.indexOf(next.section))}</span>
                {next.section.title}
              </p>
              <p className="text-sm text-graphite">
                {next.resume ? t.docView.stoppedHere(unfinished ? formatRelative(unfinished.when, locale) : "") : t.docView.nextUpDetail}
              </p>
            </div>
            <Button size="sm" className="group/start relative self-start sm:self-auto" onClick={() => onPractice(next.section.id)}>
              <StartLabel>
                {next.resume && unfinished ? continueLabel(t, unfinished) : againLabel(t, next.section.state, t.docView.start)}
                {!(next.resume && unfinished) && <StarCostMark />}
              </StartLabel>
            </Button>
          </>
        ) : (
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs text-brand">{t.docView.caughtUp}</p>
            <p className="mt-1 text-lg text-ink">{t.docView.caughtUpTitle}</p>
            <p className="text-sm text-graphite">{t.docView.caughtUpDetail}</p>
          </div>
        )}
      </section>

      <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-ink">{t.docView.sections}</h3>
        <SearchField value={query} onChange={setQuery} placeholder={t.docView.find} label={t.docView.find} className="w-full sm:w-64" />
      </div>
      {q && (
        <p className="mt-3 px-3 text-sm text-graphite">
          {t.docView.matches(rows.length, doc.sections.length)} &ldquo;{query.trim()}&rdquo;
        </p>
      )}

      <ul className="mt-2 divide-y divide-line">
        {rows.map(({ s, n }) => {
          const resumeHere = unfinishedAt(unfinished, doc.id, s.id);
          return (
            <li
              key={s.id}
              className="group relative flex items-center gap-3 px-3 py-3 text-sm text-ink transition-colors hover:bg-brand-wash has-[:focus-visible]:bg-brand-wash"
            >
              {/* 整行是 "打开章节抽屉" 的按钮 (铺满整行, 在最底层); 开练的按钮叠在上面. 两个是兄弟元素, 按钮不嵌套 */}
              <button
                type="button"
                onClick={() => onOpenSection(s.id)}
                aria-label={`${n} ${s.title}`}
                className="absolute inset-0 focus-ring"
              />
              {/* 编号: 悬停这一行时换成品牌紫小三角 (像歌单的播放键), 和行末出现的 Practice 是同一个意思 */}
              <span className="pointer-events-none relative grid w-5 shrink-0 font-mono text-xs text-graphite">
                <span className="col-start-1 row-start-1 transition-opacity md:group-hover:opacity-0 md:group-has-[:focus-visible]:opacity-0">
                  {n}
                </span>
                <PlayIcon className="col-start-1 row-start-1 size-3.5 self-center fill-current text-brand opacity-0 transition-opacity max-md:hidden md:group-hover:opacity-100 md:group-has-[:focus-visible]:opacity-100" />
              </span>
              <span className={`pointer-events-none relative min-w-0 flex-1 truncate transition-colors group-hover:text-brand ${isKnown(s.state) ? "" : "font-medium"}`}>
                <Highlight text={s.title} query={q} />
              </span>
              <span className="pointer-events-none relative">
                <StatePill state={s.state} />
              </span>
              {/* 悬停这一行: 行末展开 "Practice" (把状态往左挤), 点它直接开练. 宽度用 grid 的 0fr → 1fr 过渡.
                  手机上没有悬停: 不显示, 开练在章节抽屉底部 (手机上抽屉铺满全屏, 本来就像换了一页) */}
              <span className="relative grid grid-cols-[0fr] transition-[grid-template-columns] duration-300 ease-out max-md:hidden md:group-hover:grid-cols-[1fr] md:group-has-[:focus-visible]:grid-cols-[1fr]">
                <span className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => onPractice(s.id)}
                    aria-label={`${resumeHere ? t.docView.continue : againLabel(t, s.state, t.docView.practice)} ${s.title}`}
                    className={buttonClasses("primary", "xs", "ml-1")}
                  >
                    {resumeHere ? continueLabel(t, resumeHere) : againLabel(t, s.state, t.docView.practice)}
                  </button>
                </span>
              </span>
              <ChevronRightIcon className="pointer-events-none relative size-3.5 shrink-0 text-graphite transition-transform group-hover:translate-x-0.5" />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
