"use client";

/**
 * 一轮学习: 一次只放一道题. 题目, 批改, 追问都来自后端 (一轮是一张 LangGraph 图, 见 docs/learn-loop.md):
 *   快速检查   选一个 → Check answer → 交给后端 → 对 / 不对 + 讲解 + 原文 → 下一题
 *   用自己的话 写一段 → Submit → 后端批改: 讲全了 → 讲解; 漏了要点 → 讲到了什么, 漏了什么 + 追问一次
 *   闪卡       点卡片翻面 (背面随题给) → 自己说记得怎么样 → 交给后端 → 下一张
 *
 * 每交一次, 后端返回这一轮的新状态 (LearnRound): 刚交的那道题的批改 (feedback) + 下一题 / 追问 / 收获.
 * 题目先显示批改, 用户点 "下一题" 才换成返回里的下一题.
 * 状态都在后端: 刷新页面, 换标签, 明天回来, 都能从停下的地方接着做 (首页的 Continue).
 */

import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { IconButton } from "@/components/ui/icon-button";
import { CloseIcon } from "@/components/ui/icons";
import type { LearnRound } from "@/lib/api/client";
import { ErrorCode, errorMessage } from "@askfolio/core/api";
import { answerAction, fixDictationAction, loadRoundAction } from "../actions";
import { modeOfKind, type TypePreference } from "@askfolio/core/learn";
import { ScopeTile } from "./parts";
import type { Scope } from "../utils/scope";
import { GoalsStrip, LessonStep, PreparingNext, TutorNote } from "./adaptive-parts";
import { CardStep } from "./card-step";
import { ChoiceStep } from "./choice-step";
import { ExplainStep } from "./explain-step";
import { TypeRow } from "./type-row";

/** 交一次答案: 返回这一轮的新状态; 出错时返回 null (错误已经显示在页面上) */
export type Send = (answer: string, followUp?: boolean) => Promise<LearnRound | null>;

export function Round({
  scope,
  round: first,
  preference,
  where,
  askAbout,
  onExit,
  onFinish,
}: {
  /** 这一轮练的是什么 (一节, 一份文档, 混合, 从 Ask 来的一问) */
  scope: Scope;
  /** 开一轮 / 接着做时后端返回的状态 */
  round: LearnRound;
  /** 首页角落的题型设置: 自动, 或者总是某一种 (题型一轮开始时就定了, 这里只用来写说明) */
  preference: TypePreference;
  /** 一道题出自哪: "文档 · 章节" (混合练习, 整份文档时每道题上标出来) */
  where: (sectionId: string) => { doc: string; section: string } | undefined;
  askAbout: (text: string) => string;
  onExit: () => void;
  onFinish: (round: LearnRound) => void;
}) {
  const t = useT();
  const [round, setRound] = useState(first);
  const [error, setError] = useState<string | null>(null);

  const send: Send = async (answer, followUp = false) => {
    setError(null);
    const result = await answerAction(round.id, { index: round.index, follow_up: followUp, lesson: false, answer });
    if (result.ok) return result.data;
    if (result.error.code === ErrorCode.ROUND_ANSWER_CONFLICT) {
      // 这一步已经交过了 (连点两下, 另一个标签页): 刷新到后端现在等的那一步
      const fresh = await loadRoundAction(round.id);
      if (fresh.ok) {
        if (fresh.data.status === "finished") onFinish(fresh.data);
        else setRound(fresh.data);
      }
    }
    setError(errorMessage(result.error, t));
    return null;
  };

  // 看完批改, 去下一题 (或者收获)
  const advance = (next: LearnRound) => {
    if (next.status === "finished") onFinish(next);
    else setRound(next);
  };

  // 自适应: 交完答案下一步在后台准备 (模型在想下一题), 返回里 preparing=true.
  // 用户读讲解的时候它在跑, 点「下一题」时多半已经好了; 还没好就每秒读一次, 好了就换上
  const finish = useRef(onFinish);
  finish.current = onFinish;
  useEffect(() => {
    if (!round.preparing) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const poll = async () => {
      const fresh = await loadRoundAction(round.id);
      if (stopped) return;
      if (fresh.ok && !fresh.data.preparing) {
        if (fresh.data.status === "finished") finish.current(fresh.data);
        else setRound(fresh.data);
      } else timer = setTimeout(poll, 1000);
    };
    timer = setTimeout(poll, 400);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [round.id, round.preparing, round.index]);

  const adaptive = round.mode === "adaptive";
  const question = round.question;
  const lesson = round.lesson;
  const goalOf = (sectionId: string) => round.goals.find((g) => g.section_id === sectionId);

  const header = (
    <>
      <header className="flex items-center gap-3">
        <ScopeTile contentType={scope.contentType} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-medium text-ink">{scope.name}</p>
          {scope.detail && <p className="truncate text-sm text-graphite">{scope.detail}</p>}
        </div>
        {!adaptive && <Progress done={round.index} total={round.total} />}
        <IconButton label={t.learn.round.end} onClick={onExit} className="-mr-1.5">
          <CloseIcon />
        </IconButton>
      </header>
      {adaptive && <GoalsStrip goals={round.goals} current={(question ?? lesson)?.section_id} />}
    </>
  );

  // 自适应: 下一步还在准备 / 讲解卡
  if (round.preparing || lesson) {
    return (
      <div className="p-4 md:p-6">
        {header}
        <div className="mx-auto mt-5 max-w-2xl">
          {lesson ? (
            <>
              <TutorNote note={round.note} />
              <LessonStep
                key={`lesson-${round.index}`}
                lesson={lesson}
                goal={goalOf(lesson.section_id)?.title ?? scope.name}
                onAck={async () => {
                  setError(null);
                  const result = await answerAction(round.id, { index: round.index, follow_up: false, lesson: true, answer: "ok" });
                  if (result.ok) advance(result.data);
                  else setError(errorMessage(result.error, t));
                }}
              />
            </>
          ) : (
            <PreparingNext />
          )}
          {error && <Alert className="mt-4">{error}</Alert>}
        </div>
      </div>
    );
  }

  if (!question) return null; // 做完了的一轮不会停在这里 (advance 已经去了收获)
  const mode = modeOfKind[question.kind];
  const number = round.index + 1;
  // 自适应的一轮题数不固定: 没有 "最后一题", 做完由后端决定
  const last = !adaptive && round.index === round.total - 1;
  // 每道题上标出处: 混合练习标 "文档 · 章节", 练整份文档标章节; 练一节时不标 (头部已经写了)
  const at = where(question.section_id);
  const from = at && (scope.level === "section" ? undefined : scope.level === "document" ? at.section : `${at.doc} · ${at.section}`);

  return (
    <div className="p-4 md:p-6">
      {header}

      <div className="mx-auto mt-5 max-w-2xl">
        {/* 自适应: Folio 说一句为什么出这道题 (题型由模型选, 不再写 "系统按掌握程度选的") */}
        {adaptive ? (
          <TutorNote note={round.note} />
        ) : (
          <TypeRow
            mode={mode}
            auto={preference === "auto"}
            note={preference === "auto" ? t.learn.round.reasons[mode] : t.learn.round.yourDefault}
          />
        )}

        {/* key: 换题时重新挂载, 选项和输入框回到空的 (追问还是同一道题, 不换 key) */}
        <div className={adaptive ? "" : "mt-5"}>
          {question.kind === "choice" ? (
            <ChoiceStep key={question.id} number={number} from={from} question={question} last={last} askAbout={askAbout} send={send} advance={advance} />
          ) : question.kind === "explain" ? (
            <ExplainStep
              key={question.id}
              number={number}
              from={from}
              question={question}
              followUp={round.follow_up}
              last={last}
              askAbout={askAbout}
              send={send}
              onFollowUp={setRound}
              advance={advance}
              polish={(text) => fixDictationAction(round.id, text)}
            />
          ) : (
            <CardStep key={question.id} number={number} total={adaptive ? undefined : round.total} label={from ?? scope.name} card={question} send={send} advance={advance} />
          )}
        </div>

        {error && <Alert className="mt-4">{error}</Alert>}
      </div>
    </div>
  );
}

/** 进度: 几段短条 (做完的墨色, 当前这题品牌色) + 2 / 5. 只说到第几题, 不说对了几题 */
function Progress({ done, total }: { done: number; total: number }) {
  const t = useT().learn.round;
  return (
    // 一行: 短条 + 2 / 5, 和右边的关闭按钮垂直居中对齐
    <div className="flex items-center gap-2.5" aria-label={t.progress(done + 1, total)}>
      <span className="hidden gap-1 sm:flex">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1 w-4 rounded-full ${i < done ? "bg-ink" : i === done ? "bg-brand" : "bg-line"}`} />
        ))}
      </span>
      <span className="font-mono text-xs text-graphite">
        {done + 1} / {total}
      </span>
    </div>
  );
}
