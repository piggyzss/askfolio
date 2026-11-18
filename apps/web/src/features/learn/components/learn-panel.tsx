"use client";

/**
 * Learn 标签 (学习链路的第三步). 学习单位是 文档 → 章节 (见 docs/ideas/learning-loop.md 第三节).
 * 每一层只回答一个问题 (docs/product/design-log.md), 切换都在浏览器里:
 *   首页 (home.tsx)            我现在该练什么? → 一个主角 (Continue 或 Next up) + 文档列表 + 题型设置
 *   文档页 (doc-view.tsx)       这份文档我学到哪了? → 进度 + Next up + 章节目录
 *   章节抽屉 (section-drawer.tsx) 这一节我掌握得怎样? → 状态的依据 + 原文 + 答过的题 (叠在文档页上, 只用来看)
 *   一轮 (round.tsx)      一次一道题
 *   收获 (summary.tsx)    这一轮弄清楚了什么
 * 一轮和收获只认 "练习范围" (Scope: 一节 / 一份文档 / 混合 / Ask 带过来的一问), 不关心从哪进来; 结束或退出时回到进来的地方.
 *
 * 数据都在后端 (docs/learn-loop.md): 打开标签时取总览 (文档 → 节 → 掌握程度, 没做完的一轮);
 * 一轮是一张 LangGraph 图, 状态存在存档器里, 刷新页面, 换标签, 明天回来都能接着做.
 * 一轮做完 / 退出时重新取总览: 各节的掌握程度, Continue 都跟着变.
 */

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LearnArt, PreparingArt } from "@/components/illustrations/scenes";
import { KbTabLink } from "@/components/layout/kb-nav";
import { useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { Toast, type ToastTone } from "@/components/ui/toast";
import { buttonClasses } from "@/components/ui/button";
import { CheckIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { TypingDots } from "@/components/ui/typing-dots";
import type { LearnRound } from "@/lib/api/client";
import { ErrorCode, errorMessage } from "@askfolio/core/api";
import { routes } from "@/lib/routes";
import type { Dictionary } from "@askfolio/core/locales";
import type { DocumentSummary } from "@/types/documents";
import { type ActionResult, loadOverviewAction, loadRoundAction, savePreferenceAction, startRoundAction } from "../actions";
import { fromOverview, isKnown, type LearnDocument, type TypePreference, type Unfinished, unfinishedAt } from "@askfolio/core/learn";
import { DocView } from "./doc-view";
import { documentScope, LearnHome, mixedScope, sectionScope } from "./home";
import type { Scope } from "./parts";
import { Round } from "./round";
import { SectionDrawer } from "./section-drawer";
import { Summary } from "./summary";

/** 首页 / 文档页 (section = 文档页上开着章节抽屉): 一轮结束或退出时回到这里 */
type Place = { at: "home" } | { at: "doc"; docId: string } | { at: "section"; docId: string; sectionId: string };
type View =
  | Place
  // 正在开一轮: 后端出 10 道题要几秒 (调模型)
  | { at: "preparing"; scope: Scope; from: Place }
  | { at: "round"; scope: Scope; round: LearnRound; from: Place }
  | { at: "summary"; scope: Scope; round: LearnRound; from: Place };

type Overview = { documents: LearnDocument[]; unfinished: Unfinished };

type ActionError = Extract<ActionResult<unknown>, { ok: false }>["error"];

/**
 * 操作失败 (开一轮, 接着做, 存题型) 用右上角的通知说, 不占面板: 面板上该显示什么还显示什么.
 * 免费轮次用完是 "警告" (黄色: 不是出错, 明天就恢复), 其他是 "出错" (红色).
 * 通知挂在最外层: 换页 (首页 → 文档页) 时不会因为重新挂载又弹一次
 */
export function LearnPanel(props: { kbId: string; documents: DocumentSummary }) {
  const dict = useT();
  const [notice, setNotice] = useState<{ id: number; message: string; tone: ToastTone } | null>(null);
  const notify = useCallback(
    (error: ActionError) =>
      setNotice({
        id: Date.now(),
        message: errorMessage(error, dict),
        tone: error.code === ErrorCode.LEARN_ROUNDS_EXHAUSTED ? "warning" : "error",
      }),
    [dict],
  );
  return (
    <>
      <LearnViews {...props} notify={notify} />
      <Toast id={notice?.id} message={notice?.message} tone={notice?.tone} />
    </>
  );
}

function LearnViews({
  kbId,
  documents: summary,
  notify,
}: {
  kbId: string;
  documents: DocumentSummary;
  notify: (error: ActionError) => void;
}) {
  // 从 Ask 的 "Quiz me on this" 带过来的问题 (地址里的 ?quiz=): 就这一问开一轮. 在浏览器里读 (换标签不回服务器)
  const params = useSearchParams();
  const quiz = params.get("quiz") ?? undefined;
  const dict = useT();
  const t = dict.learn;
  // 题型: 默认自动 (按章节的掌握程度安排); 首页角落可以改成总是某一种. 每个知识库各存一份 (后端), 总览里带回来
  const [preference, setPreference] = useState<TypePreference>("auto");
  const [view, setView] = useState<View>({ at: "home" });
  const [overview, setOverview] = useState<Overview | null>(null);
  // 总览取不到: 面板上没别的可显示, 就在面板上说
  const [loadError, setLoadError] = useState<string | null>(null);
  // "去问一问": 跳到 Ask 标签, 把要问的填进提问框 (?ask=)
  const askAbout = (text: string) => routes.knowledgeBaseTab(kbId, "ask", { ask: text });

  const reload = useCallback(async () => {
    const result = await loadOverviewAction(kbId);
    if (result.ok) {
      const next = fromOverview(result.data);
      setOverview(next);
      setPreference(next.preference);
    }
    else setLoadError(errorMessage(result.error, dict));
  }, [kbId, dict]);

  // 打开标签时取一次总览 (还没有处理好的文档时不用取)
  useEffect(() => {
    if (summary.ready > 0) void reload();
  }, [reload, summary.ready]);

  // 开一轮: 在点击里调后端 (不放进 effect: 开发模式下 effect 会跑两遍, 就开了两轮, 扣两次额度)
  const start = async (scope: Scope, from: Place) => {
    setView({ at: "preparing", scope, from });
    const result = await startRoundAction(kbId, {
      level: scope.level,
      document_id: scope.documentId,
      section_id: scope.sectionId,
      question: scope.question,
      preference,
    });
    if (result.ok) setView({ at: "round", scope, round: result.data, from });
    else {
      notify(result.error);
      setView(from);
    }
  };

  // 回到没做完的一轮: 读它现在的状态 (不推进)
  const resume = async (scope: Scope, roundId: string, from: Place) => {
    const result = await loadRoundAction(roundId);
    if (result.ok) setView({ at: "round", scope, round: result.data, from });
    else {
      notify(result.error);
      void reload(); // 可能已经过期 / 不在了: Continue 跟着更新
    }
  };

  // 练一节: 没做完的那一轮就在这一节 → 接着做 (Continue), 否则新开一轮. 首页, 文档页, 章节抽屉都走这里
  const practice = (doc: LearnDocument, sectionId: string, from: Place) => {
    const scope = sectionScope(doc, sectionId);
    const open = unfinishedAt(overview?.unfinished ?? null, doc.id, sectionId);
    if (open) void resume(scope, open.roundId, from);
    else void start(scope, from);
  };

  // 回到首页 / 文档页时重新取总览: 刚做完 (或做到一半) 的那一轮改变了掌握程度和 Continue
  const leave = (to: Place) => {
    setView(to);
    void reload();
  };

  // 带过来的问题: 就这一问开一轮 (同一个问题只开一次)
  const seenQuiz = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!quiz || quiz === seenQuiz.current || summary.ready === 0) return;
    seenQuiz.current = quiz;
    void start({ level: "question", name: t.scope.fromQuestion, detail: quiz, question: quiz }, { at: "home" });
    // start 每次渲染都是新的函数; 只在带过来的问题变了时开一轮
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz, summary.ready]);

  // 章节从文档里来: 还没有就绪的文档时没东西可学, 先说清楚为什么, 给一个去 Documents 的入口
  if (summary.ready === 0) {
    return <NothingToLearn kbId={kbId} waiting={summary.total > 0} />;
  }

  const banner = loadError && (
    <div className="px-4 pt-4 md:px-6">
      <Alert>{loadError}</Alert>
    </div>
  );

  if (view.at === "preparing") {
    return (
      <ViewIn key="preparing">
        <Preparing scope={view.scope} preference={preference} />
      </ViewIn>
    );
  }

  if (view.at === "round") {
    const documents = overview?.documents ?? [];
    return (
      <ViewIn key={`round-${view.round.id}`}>
        <Round
          scope={view.scope}
          round={view.round}
          preference={preference}
          where={(sectionId) => whereOf(documents, sectionId)}
          askAbout={askAbout}
          onExit={() => leave(view.from)}
          // 做完: 总览在这里重新取一次 (收获页的 "下一节" 要用新的状态), 之后点 Done 回去就不用再取
          onFinish={(round) => {
            setView({ at: "summary", scope: view.scope, round, from: view.from });
            void reload();
          }}
        />
      </ViewIn>
    );
  }

  if (view.at === "summary") {
    return (
      <ViewIn key="summary">
        <Summary
          scope={view.scope}
          round={view.round}
          next={nextAfter(overview?.documents ?? [], view.scope, (scope) => start(scope, view.from), t)}
          askAbout={askAbout}
          onAgain={() => start(view.scope, view.from)}
          onDone={() => setView(view.from)}
        />
      </ViewIn>
    );
  }

  if (!overview) {
    return banner || <OverviewSkeleton />;
  }

  if (view.at === "home") {
    const unfinished = overview.unfinished;
    return (
      <ViewIn key="home">
        {banner}
        <LearnHome
          documents={overview.documents}
          unfinished={unfinished}
          preference={preference}
          onPreferenceChange={(p) => {
            setPreference(p); // 先改界面, 再存; 存失败时提示, 这一次照样按新的题型出
            void savePreferenceAction(kbId, p).then((r) => !r.ok && notify(r.error));
          }}
          onStart={(scope) => start(scope, view)}
          onPractice={(doc, sectionId) => practice(doc, sectionId, view)}
          onOpen={(docId) => setView({ at: "doc", docId })}
          onResume={() => unfinished && resume(resumeScope(overview.documents, unfinished, t), unfinished.roundId, view)}
        />
      </ViewIn>
    );
  }

  const doc = overview.documents.find((d) => d.id === view.docId) ?? overview.documents[0];
  if (!doc) return banner || null;
  // 章节是叠在文档页上的抽屉 (只用来看): 目录留在后面, 关上回到原处. 桌面上开练是目录那一行悬停时的 Practice, 手机上在抽屉底部
  const docPlace: Place = { at: "doc", docId: doc.id };
  return (
    // key 只看文档: 开关章节抽屉不重新播放进场动画
    <ViewIn key={`doc-${doc.id}`}>
      {banner}
      <DocView
        doc={doc}
        unfinished={overview.unfinished}
        onBack={() => setView({ at: "home" })}
        onStart={(scope) => start(scope, docPlace)}
        onPractice={(sectionId) => practice(doc, sectionId, docPlace)}
        onOpenSection={(sectionId) => setView({ at: "section", docId: doc.id, sectionId })}
      />
      <SectionDrawer
        kbId={kbId}
        doc={doc}
        sectionId={view.at === "section" ? view.sectionId : null}
        onClose={() => setView(docPlace)}
        unfinished={overview.unfinished}
        onPractice={(sectionId) => practice(doc, sectionId, docPlace)}
      />
    </ViewIn>
  );
}

/**
 * 换一层 (首页 → 文档页 → 一轮 → 收获) 时的进场过渡: 淡入 + 上浮一点 (animate-view-in).
 * 每一层一个不同的 key, 换层时重新挂载, 动画重新播一次. 和标签切换的 tab-in 同一种感觉, 幅度大一点
 */
function ViewIn({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col animate-view-in">{children}</div>;
}

/** 一节出自哪: "文档名 · 节名" (每道题上标出处) */
function whereOf(documents: LearnDocument[], sectionId: string) {
  for (const doc of documents) {
    const section = doc.sections.find((s) => s.id === sectionId);
    if (section) return { doc: doc.title, section: section.title };
  }
  return undefined;
}

/** 回到没做完的一轮时, 头部写什么 (练的是一节 / 整份文档 / 混合 / 一问) */
function resumeScope(documents: LearnDocument[], unfinished: NonNullable<Unfinished>, t: Dictionary["learn"]): Scope {
  const doc = documents.find((d) => d.id === unfinished.docId);
  if (doc && unfinished.sectionId) return sectionScope(doc, unfinished.sectionId);
  if (doc) return documentScope(doc, t);
  if (unfinished.level === "question") return { level: "question", name: t.scope.fromQuestion };
  return mixedScope(t);
}

/**
 * 收获页的 "下一步": 练的是某一节时, 推荐同一份文档里后面第一个还没熟的节; 其他情况推荐混合练习
 */
function nextAfter(
  documents: LearnDocument[],
  scope: Scope,
  start: (scope: Scope) => void,
  t: Dictionary["learn"],
): { label: string; start: () => void } | undefined {
  const doc = documents.find((d) => d.id === scope.documentId);
  if (doc && scope.sectionId) {
    const at = doc.sections.findIndex((s) => s.id === scope.sectionId);
    const next = doc.sections.slice(at + 1).find((s) => !isKnown(s.state));
    if (next) return { label: t.summary.next(next.title), start: () => start(sectionScope(doc, next.id)) };
  }
  if (scope.level === "mixed") return undefined;
  return { label: t.scope.mixed, start: () => start(mixedScope(t)) };
}

/**
 * 开一轮时插画演哪一场, 跟着题型设置: 闪卡 → 发牌, 快速检查 → 想题 (? → A → 对勾), 用自己的话讲 → 写题.
 * "自动" 时这一轮是什么题型要等后端出完题才知道, 统一用发牌
 */
const PREPARING_SCENE = { auto: "dealing", cards: "dealing", quick: "thinking", explain: "writing" } as const satisfies Record<
  TypePreference,
  "writing" | "dealing" | "thinking"
>;

/**
 * 开一轮时: 后端在出题 (调模型, 要 5–6 秒). 一张动画插画 + 横排的三步 (读这一节 → 出题 → 对照原文检查).
 * 出题本身没有进度可报, 三步按经验时间亮起 (每 2 秒一步), 最后一步停在那等结果.
 */
function Preparing({ scope, preference }: { scope: Scope; preference: TypePreference }) {
  const t = useT().learn;
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const steps = [t.preparing.steps.read, t.preparing.steps.write, t.preparing.steps.check];
  const current = Math.min(steps.length - 1, Math.floor(seconds / 2));
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center" role="status" aria-live="polite">
      <PreparingArt className="w-44" scene={PREPARING_SCENE[preference]} />
      <p className="mt-4 text-lg text-ink">{t.preparing.title}</p>
      <p className="mt-1.5 max-w-sm text-sm text-balance text-graphite">{t.preparing.text(scope.name)}</p>
      <ol className="mt-6 flex w-full max-w-sm items-start">
        {steps.map((step, i) => {
          const done = i < current;
          const now = i === current;
          return (
            <li key={step} className="relative flex flex-1 flex-col items-center gap-2">
              {/* 和前一步之间的连线: 前一步做完了就变成绿色 */}
              {i > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute top-3 right-[calc(50%+18px)] left-[calc(-50%+18px)] h-px transition-colors duration-300 ${i <= current ? "bg-ok/40" : "bg-line-strong"}`}
                />
              )}
              <span
                className={`grid size-6 place-items-center rounded-full text-[11px] transition-colors duration-300 ${done ? "bg-ok/15 text-ok" : now ? "bg-brand/12 text-brand" : "bg-line text-graphite/60"}`}
              >
                {done ? (
                  <CheckIcon className="size-3.5" />
                ) : now ? (
                  <span className="flex items-center gap-[3px]" aria-hidden="true">
                    <TypingDots className="size-[3px] bg-brand" />
                  </span>
                ) : (
                  i + 1
                )}
              </span>
              <span className={`text-xs transition-colors duration-300 ${now ? "text-ink" : done ? "text-graphite" : "text-graphite/60"}`}>{step}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-4 p-4 md:p-6" aria-busy="true">
      <Skeleton shape="tile" className="h-28 w-full" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton shape="tile" className="h-32" />
        <Skeleton shape="tile" className="h-32" />
      </div>
    </div>
  );
}

/**
 * 还没有可学的: 没有文档 (先去上传), 或者文档还在处理 (等一会儿).
 * 和其他标签的空状态一样: 居中, 插画 + 标题 + 一句说明 + 一个按钮
 */
function NothingToLearn({ kbId, waiting }: { kbId: string; waiting: boolean }) {
  const t = useT().learn.empty;
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
      <LearnArt className="w-40" />
      <h2 className="mt-4 text-lg text-ink">{waiting ? t.waitingTitle : t.title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-balance text-graphite">
        {waiting ? t.waitingText : t.text}
      </p>
      {!waiting && (
        <KbTabLink href={routes.knowledgeBaseTab(kbId, "documents")} className={buttonClasses("primary", "sm", "mt-5")}>
          {t.upload}
        </KbTabLink>
      )}
    </div>
  );
}
