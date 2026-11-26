"use client";

/**
 * 问答面板: 链路 B 在页面上的入口. 只管界面, 请求和流的状态机在 use-ask-stream.ts,
 * 提问框在 composer.tsx, 能不能问 (以及对应的文案) 在 blockers.tsx.
 *
 * 从上到下: 右上角的 History → 提问框 → 还没问时是建议问题和开场白, 问了之后是当前这一问一答.
 * 提问框放在最上面: 不管回答多长, 第一屏都能看到它.
 * 多轮对话: 同一段对话里接着问, 后端会带上前几轮 (追问里的「它」能接上). 这段对话里已经答完的,
 * 挪到当前这一问的上方, 字小一号 (EarlierTurns); 「新对话」清掉它们、换一个会话. 更早的对话在 History 抽屉里.
 *
 * 和 AutoRefresh 的轮询对比: 轮询是 "我隔一会儿问一次", 适合几秒到几十秒的后台任务;
 * SSE 是 "服务端有了就推", 适合字一个个往外冒的场景. 轮询做不出打字机效果.
 */

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { KbTabLink, useTabActive } from "@/components/layout/kb-nav";
import { useEffect, useRef, useState } from "react";
import { Button, buttonClasses, textLinkClasses } from "@/components/ui/button";
import { PlusIcon, RetryIcon, SparkleIcon } from "@/components/ui/icons";
import { AskArt } from "@/components/illustrations/scenes";
import { Chip } from "@/components/ui/chip";
import { CopyButton } from "@/components/ui/copy-button";
import { TypingDots } from "@/components/ui/typing-dots";
import { Rich } from "@/components/ui/rich";
import { useT } from "@/components/layout/locale-provider";
import type { DocumentSummary } from "@/types/documents";
import type { AnswerSource } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { askCopy } from "./blockers";
import type { Quota } from "@askfolio/core/quota";
import { CitedSources } from "./citations";
import { Composer } from "./composer";
import { HistoryDrawer } from "./history-drawer";
import { AnswerText, Exchange } from "./exchange";
import { useAskStream } from "../hooks/use-ask-stream";
import { SearchSteps } from "./search-steps";
import { useFollowScroll } from "../hooks/use-follow-scroll";
import { useTypewriter } from "../hooks/use-typewriter";

export function AskPanel({
  kbId,
  kbName,
  documents,
  quota,
  suggestions = [],
}: {
  kbId: string;
  kbName: string;
  documents: DocumentSummary;
  /** 提问框左下角 ⓘ 里的额度说明 (见 quota.ts) */
  quota?: Quota;
  /** 从文档里出的建议问题 (后端检索验证过, 各文档轮流, 新的文档在前); 没有就用通用的几组 */
  suggestions?: string[];
}) {
  const t = useT().ask;
  const copy = askCopy(documents, t.blockers);
  const { answer, sources, steps, query, phase, message, fixInSettings, ask, newConversation, stop } =
    useAskStream(kbId);
  // 这段对话里已经答完的轮次 (旧的在前): 追问时把上一问一答挪进来
  const [earlier, setEarlier] = useState<Turn[]>([]);
  const streaming = phase === "streaming";
  const [question, setQuestion] = useState("");
  // 当前这一问: 发出去之后清空输入框, 问题显示在下面的对话里 (右侧的气泡)
  const [asked, setAsked] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // 建议问题现在显示第几组 ("More ideas" 换一组)
  const [group, setGroup] = useState(0);

  // 带过来的问题变了就填进输入框, 并收起之前的那一问一答 (不然新问题下面还挂着上一个回答, 互相干扰).
  // 在渲染时比较, 不用 effect: 和 LinkTabs 跟随地址的做法一样
  // 从别的标签带过来的问题 (地址里的 ?ask=, 比如 Learn 的 "Ask about this"): 填进输入框, 用户可以改一改再发.
  // 在浏览器里读地址 (换标签不回服务器, 服务端看不到这次的 ?ask=)
  const prefill = useSearchParams().get("ask") ?? undefined;
  const [seenPrefill, setSeenPrefill] = useState<string | undefined>(undefined);
  if (prefill && prefill !== seenPrefill) {
    setSeenPrefill(prefill);
    setQuestion(prefill);
    setAsked(null);
  }

  // "New question": 收起当前的一问一答, 回到还没提问的样子 (建议问题和 "More ideas" 也回来了).
  // 还在生成就先停下 (不再计费); 显示 "Stopped." 也没关系, 那一问已经收起来了
  function startOver() {
    newConversation();
    setEarlier([]);
    setAsked(null);
    setQuestion("");
    inputRef.current?.focus();
  }
  // 填进去之后聚焦输入框 (只是聚焦, 不改状态)
  useEffect(() => {
    if (prefill) inputRef.current?.focus();
  }, [prefill]);

  // 屏幕上露出来的回答: 收到的字匀速吐出来 (use-typewriter.ts). 流结束了字可能还没吐完, 吐完才算 "写完了"
  // 不是当前标签 (被隐藏) 时不播打字动画, 直接到全文: 没人看, 不白白每秒刷新 60 次
  const active = useTabActive();
  const shown = useTypewriter(answer, !streaming, !active);
  const typing = streaming || shown.length < answer.length;
  // 发出去了, 第一个字还没到: 模型在 "思考"
  const thinking = streaming && !shown;
  const body = useFollowScroll<HTMLDivElement>(shown, active);

  function submit(q: string) {
    // 追问: 上一问答完了 (不是出错) 就挪进「这段对话里之前的」; 重试同一问不挪
    if (asked && phase === "done" && answer && q !== asked) {
      setEarlier((prev) => [...prev, { question: asked, answer, sources }]);
    }
    body.follow();
    setAsked(q);
    setQuestion("");
    ask(q);
  }

  // 点建议问题: 填进输入框并聚焦, 用户可以改一改再发
  function pick(text: string) {
    setQuestion(text);
    inputRef.current?.focus();
  }

  // 回答失败: 把这一问放回输入框 (想改一改再问不用重打); 说明旁边另有「重试」原样再问一次.
  // 只在输入框空着时放, 不覆盖用户已经开始打的下一问. 在渲染时比较 (同上面的 prefill), 不用 effect
  const [refilled, setRefilled] = useState<string | null>(null);
  if (phase === "error" && asked && refilled !== asked) {
    setRefilled(asked);
    if (!question) setQuestion(asked);
  }
  if (phase !== "error" && refilled) setRefilled(null);

  const hasResult = Boolean(asked && (answer || streaming || message)) || earlier.length > 0;
  const retry = phase === "error" && asked && (
    <button
      type="button"
      onClick={() => submit(asked)}
      className="ml-2 inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-2.5 py-0.5 align-middle text-xs text-ink transition hover:border-line-strong focus-ring"
    >
      <RetryIcon className="size-3" />
      {t.panel.retry}
    </button>
  );
  const note = message && (
    <p className={`text-sm ${phase === "error" ? "text-danger" : "text-graphite"}`}>
      {message}
      {retry}
      {fixInSettings && (
        <>
          {" "}
          <Link href={routes.settingsModel} className={textLinkClasses}>
            {t.panel.openSettings}
          </Link>
        </>
      )}
    </p>
  );
  // 给屏幕阅读器的状态: 只播报 "状态变了" (写完了, 出错了, 被停止了), 不逐字播报正在出字的回答
  const status =
    phase === "error" ? message : phase === "done" && !typing ? (message ?? t.panel.answerReady) : null;

  return (
    // 不画自己的卡片外框: 卡片由知识库页画
    <div className="flex flex-col">
      {/* History 在卡片右上角, 单独一行很矮的: -mr: 按钮文字对齐提问框的右边缘. 问答只给主人, 历史也只给主人看 */}
      <div className="flex justify-end px-3 pt-2 md:px-4">
        <span className="-mr-2 flex items-center">
          {hasResult && (
            <Button variant="ghost" size="compact" onClick={startOver}>
              <PlusIcon />
              {t.panel.newQuestion}
            </Button>
          )}
          <HistoryDrawer kbId={kbId} kbName={kbName} />
        </span>
      </div>

      <div className="px-3 pt-1 pb-3 md:px-4 md:pb-4">
        <Composer
          value={question}
          onChange={setQuestion}
          onSubmit={submit}
          onStop={stop}
          streaming={streaming}
          disabled={copy.blocked}
          placeholder={copy.placeholder}
          quota={quota}
          inputRef={inputRef}
        />

        {/* 还没问: 建议问题紧跟在提问框下面, 点一下填进去; 最后一个 "More ideas" 换一组 */}
        {!hasResult && !copy.blocked && (
          <div className="mt-3 flex flex-wrap items-center gap-2 px-1">
            {suggestionGroup(suggestions.length > 0 ? groupsOf(suggestions) : t.suggestions, group).map((text) => (
              <Chip key={text} mono={false} onClick={() => pick(text)}>
                {text}
              </Chip>
            ))}
            <button
              type="button"
              onClick={() => setGroup(group + 1)}
              className="inline-flex items-center gap-1 rounded-full px-1.5 text-xs text-graphite transition hover:text-ink focus-ring"
            >
              <RetryIcon className="size-3.5" />
              {t.panel.moreIdeas}
            </button>
          </div>
        )}
      </div>

      <p role="status" className="sr-only">
        {status}
      </p>
      {/* aria-busy: 回答还在出字, 屏幕阅读器先别读这一块; 写完了由上面的 status 告诉它 */}
      <div ref={body.ref} aria-busy={typing} className="flex-1 px-5 pt-2 pb-6 md:px-6">
        {earlier.length > 0 && <EarlierTurns turns={earlier} kbId={kbId} />}
        {hasResult && asked ? (
          // 气泡下面: 写完之后是 Copy + 说明 (出错, 被停止, 被截断); 还没有一个字时说明直接放在气泡里
          <Exchange
            question={asked}
            steps={
              (query || steps.length > 0) && (
                <>
                  {/* 追问被改写成独立的问题再查找: 让用户看得出系统有没有理解对「它」 */}
                  {query && <p className="mb-2 text-xs text-graphite">{t.panel.searchedFor(query)}</p>}
                  {steps.length > 0 && <SearchSteps steps={steps} writing={thinking && sources.length > 0} />}
                </>
              )
            }
            footer={
              shown &&
              !typing && (
                <div className="space-y-2.5">
                  {/* 回答里引用到的文档, 点了在文档抽屉里打开原文并高亮那一段 */}
                  <CitedSources text={answer} sources={sources} kbId={kbId} />
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <CopyButton text={answer} subtle />
                    {/* Ask → Learn: 就这一问出几道题. 回答被停止 / 出错时没有 (没什么可考的) */}
                    {phase === "done" && !message && (
                      <KbTabLink
                        href={routes.knowledgeBaseTab(kbId, "learn", { quiz: asked })}
                        className="inline-flex items-center gap-1 rounded-full text-xs text-graphite transition hover:text-brand focus-ring"
                      >
                        <SparkleIcon className="size-3.5" />
                        {t.panel.quizMe}
                      </KbTabLink>
                    )}
                    {note}
                  </div>
                </div>
              )
            }
          >
            {shown ? (
              <AnswerText text={shown} streaming={typing} sources={sources} kbId={kbId} />
            ) : thinking ? (
              <p className="flex items-end text-sm text-graphite">
                {t.panel.thinking}
                {/* 三个小点依次跳起, 大小和文字里的句点差不多, 贴着文字基线 */}
                <span className="mb-[5px] ml-0.5 flex gap-[3px]">
                  <TypingDots className="size-[3px] bg-graphite" />
                </span>
              </p>
            ) : (
              note
            )}
          </Exchange>
        ) : earlier.length > 0 ? null : (
          <Intro
            kbName={kbName}
            blocked={copy.blocked}
            note={<Rich text={copy.note} em="text-ink" />}
            // 还没有文档: 和 Learn 的空状态一样给一个去 Documents 的入口 (代替原来的新手引导气泡)
            uploadHref={documents.total === 0 ? routes.knowledgeBaseTab(kbId, "documents") : undefined}
          />
        )}
      </div>
    </div>
  );
}

// 建议问题: 从文档里出的 (文档索引时生成, 检索验证过, 见 services/api/app/modules/documents/index/services/suggestions.py), 三个一组;
// 还没有 (没配模型, 或者模型出的题都没通过检索验证) 时用通用的几组 (文案在 packages/core/src/locales 的 ask.suggestions). "More ideas" 在组之间换
function suggestionGroup(groups: string[][], n: number): string[] {
  return groups[n % groups.length];
}

function groupsOf(questions: string[], size = 3): string[][] {
  const groups: string[][] = [];
  for (let i = 0; i < questions.length; i += size) groups.push(questions.slice(i, i + size));
  return groups;
}

// 还没提问时下面的空白处: 插画 + 一句话 + 说明 (不能问的时候说明原因); 没有文档时再给一个去上传的按钮
function Intro({
  kbName,
  blocked,
  note,
  uploadHref,
}: {
  kbName: string;
  blocked: boolean;
  note: React.ReactNode;
  uploadHref?: string;
}) {
  const t = useT().ask.panel;
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-8 text-center">
      <AskArt className="w-32" />
      <p className="mt-4 text-base font-medium text-ink">
        {blocked ? t.introBlocked : t.introReady(kbName)}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-graphite">{note}</p>
      {uploadHref && (
        <KbTabLink href={uploadHref} className={buttonClasses("primary", "sm", "mt-5")}>
          {t.uploadFile}
        </KbTabLink>
      )}
    </div>
  );
}

type Turn = { question: string; answer: string; sources: AnswerSource[] };

/** 这段对话里之前的问答: 和当前这一问同样的气泡, 字小一号、颜色淡一点, 不带复制和出处按钮 */
function EarlierTurns({ turns, kbId }: { turns: Turn[]; kbId: string }) {
  return (
    <div className="mb-8 space-y-6 text-graphite [&_p]:text-sm">
      {turns.map((turn, i) => (
        <Exchange key={i} question={turn.question}>
          <AnswerText text={turn.answer} streaming={false} sources={turn.sources} kbId={kbId} />
        </Exchange>
      ))}
    </div>
  );
}

