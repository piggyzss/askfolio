"use client";

/**
 * 一轮学习: 一次只放一道题.
 *   快速检查   选一个 → Check answer → 对 / 不对 + 讲解 + 原文 → 下一题
 *   用自己的话 写一段 → Submit → 讲到了什么, 漏了什么 + 追问一次 → 回答追问 → 讲解 + 原文 → 下一题
 *   闪卡       点卡片翻面 → 看答案和原文 → 自己说记得怎么样 (不判对错) → 下一张
 * 以后这几步就是 LangGraph 图里的节点: 出题 → (interrupt 等作答) → 批改 → 讲解 / 追问 → 下一题.
 * 现在是假数据 (mock.ts), 批改也是写死的. 三种题型各一个文件 (choice-step / explain-step / card-step), 共用的零件在 step-parts.tsx
 */

import { useState } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { CloseIcon } from "@/components/ui/icons";
import { questionsFor, stateOfSection } from "./mock";
import { autoMode, type Mode, type Question, ROUND_LENGTH, type TypePreference } from "./model";
import { type Scope, ScopeTile } from "./parts";
import { CardStep } from "./card-step";
import { ChoiceStep } from "./choice-step";
import { ExplainStep } from "./explain-step";
import { TypePicker } from "./type-picker";

export type Result = { question: Question; right: boolean };

// 系统为什么选这种题型: 一句话, 放在题型那一行里 (让用户明白 "这是系统替我选的, 我能改"; 要一眼读完, 不能被截断)
const REASONS: Record<Mode, string> = {
  quick: "Picked because this section is new",
  explain: "Picked because you're still learning this",
  cards: "Picked because you know this one",
};

export function Round({
  scope,
  preference,
  askAbout,
  resumeAt = 0,
  onExit,
  onFinish,
}: {
  /** 这一轮练的是什么 (一节, 一份文档, 混合, 从 Ask 来的一问) */
  scope: Scope;
  /** 首页角落的题型设置: 自动, 或者总是某一种 */
  preference: TypePreference;
  askAbout: (text: string) => string;
  /** 回到没做完的一轮 (Continue): 从第几题接着做, 前面的算已答过 (假数据里都算答对) */
  resumeAt?: number;
  onExit: () => void;
  onFinish: (results: Result[]) => void;
}) {
  const [index, setIndex] = useState(resumeAt);
  // 用户在这一轮里换了题型: 这一轮剩下的题都用它, 不再每题自动变; 下一轮重新按设置来
  const [override, setOverride] = useState<Mode | null>(null);

  // 这一题自动会用哪种题型: 练一节时看这一节的状态; 混合 / 整份文档时看这道题出自的那一节
  // (假数据的三套题库第 N 道出自同一节, 用快速检查那套找出处就行)
  const autoFor = (i: number): Mode => {
    if (scope.level === "section") return autoMode(scope.state);
    const quick = questionsFor("quick");
    return autoMode(stateOfSection(quick[i % quick.length].from.section));
  };
  const auto = preference === "auto" ? autoFor(index) : preference;
  const mode = override ?? auto;
  const question = questionAt(mode, index);

  const [results, setResults] = useState<Result[]>(() =>
    Array.from({ length: resumeAt }, (_, i) => ({ question: questionAt(autoFor(i), i), right: true })),
  );
  // 每道题上标出处: 混合练习标 "文档 · 章节", 练整份文档标章节; 练一节时不标 (头部已经写了)
  const fromOf = (q: Question) =>
    scope.level === "mixed" ? `${q.from.doc} · ${q.from.section}` : scope.level === "document" ? q.from.section : undefined;
  const last = index === ROUND_LENGTH - 1;

  function next(right: boolean) {
    const all = [...results, { question, right }];
    if (last) onFinish(all);
    else {
      setResults(all);
      setIndex(index + 1);
    }
  }

  return (
    <div className="p-4 md:p-6">
      <header className="flex items-center gap-3">
        <ScopeTile contentType={scope.contentType} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-medium text-ink">{scope.name}</p>
          {scope.detail && <p className="truncate text-sm text-graphite">{scope.detail}</p>}
        </div>
        <Progress done={index} total={ROUND_LENGTH} />
        <IconButton label="End this round" onClick={onExit} className="-mr-1.5">
          <CloseIcon />
        </IconButton>
      </header>

      <div className="mx-auto mt-5 max-w-2xl">
        <TypePicker
          mode={mode}
          auto={preference === "auto" ? auto : null}
          onChange={setOverride}
          note={
            override
              ? "Your pick for the rest of this round"
              : preference === "auto"
                ? REASONS[mode]
                : "Your default, set on the Learn home"
          }
        />

        {/* key: 换题或换题型时重新挂载, 选项和输入框回到空的 */}
        <div className="mt-5">
          {question.kind === "choice" ? (
            <ChoiceStep key={`${index}:${mode}`} number={index + 1} from={fromOf(question)} question={question} last={last} askAbout={askAbout} onNext={next} />
          ) : question.kind === "explain" ? (
            <ExplainStep key={`${index}:${mode}`} number={index + 1} from={fromOf(question)} question={question} last={last} askAbout={askAbout} onNext={next} />
          ) : (
            <CardStep key={`${index}:${mode}`} number={index + 1} total={ROUND_LENGTH} label={fromOf(question) ?? scope.name} card={question} onNext={next} />
          )}
        </div>
      </div>
    </div>
  );
}

/** 第 i 题 (假数据: 每种题型的题库循环出) */
function questionAt(mode: Mode, i: number): Question {
  const bank = questionsFor(mode);
  return bank[i % bank.length];
}

/** 进度: 几段短条 (做完的墨色, 当前这题品牌色) + 2 / 5. 只说到第几题, 不说对了几题 */
function Progress({ done, total }: { done: number; total: number }) {
  return (
    // 一行: 短条 + 2 / 5, 和右边的关闭按钮垂直居中对齐
    <div className="flex items-center gap-2.5" aria-label={`Question ${done + 1} of ${total}`}>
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
