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
 * 现在全是假数据 (mock.ts); 以后一轮学习是一张 LangGraph 图, 状态存在 checkpointer 里, 刷新也能接着学.
 */

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { LearnArt } from "@/components/illustrations/scenes";
import { KbTabLink } from "@/components/layout/kb-nav";
import { buttonClasses } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import type { DocumentSummary } from "@/types/documents";
import { DocView } from "./doc-view";
import { LearnHome, MIXED, sectionScope } from "./home";
import { DOCUMENTS, UNFINISHED } from "./mock";
import { type LearnDocument, type TypePreference, unfinishedAt } from "./model";
import type { Scope } from "./parts";
import { type Result, Round } from "./round";
import { SectionDrawer } from "./section-drawer";
import { Summary } from "./summary";

/** 首页 / 文档页 (section = 文档页上开着章节抽屉): 一轮结束或退出时回到这里 */
type Place = { at: "home" } | { at: "doc"; docId: string } | { at: "section"; docId: string; sectionId: string };
type View =
  | Place
  | { at: "round"; scope: Scope; run: number; from: Place; resumeAt?: number }
  | { at: "summary"; scope: Scope; results: Result[]; from: Place };

export function LearnPanel({
  kbId,
  documents,
}: {
  kbId: string;
  documents: DocumentSummary;
}) {
  // 从 Ask 的 "Quiz me on this" 带过来的问题 (地址里的 ?quiz=): 就这一问开一轮. 在浏览器里读 (换标签不回服务器)
  const quiz = useSearchParams().get("quiz") ?? undefined;
  // 题型: 默认自动 (按章节的掌握程度安排); 首页角落可以改成总是某一种. 以后存在用户设置里
  const [preference, setPreference] = useState<TypePreference>("auto");
  const [view, setView] = useState<View>({ at: "home" });
  // 上次没做完的一轮 (假数据). 回到它并做完之后就没有了, Continue 跟着消失
  const [unfinished, setUnfinished] = useState(UNFINISHED);
  // "去问一问": 跳到 Ask 标签, 把要问的填进提问框 (?ask=)
  const askAbout = (text: string) => routes.knowledgeBaseTab(kbId, "ask", { ask: text });

  // run: 同一个范围再来一轮时也要重新挂载 Round (回到第一题). resumeAt: 回到没做完的一轮, 从第几题接着做
  const start = (scope: Scope, from: Place, resumeAt?: number) => setView({ at: "round", scope, run: Date.now(), from, resumeAt });
  // 练一节: 没做完的那一轮就在这一节 → 接着做 (Continue), 否则新开一轮. 首页, 文档页, 章节抽屉都走这里
  const practice = (doc: LearnDocument, sectionId: string, from: Place) =>
    start(sectionScope(doc, sectionId), from, unfinishedAt(unfinished, doc.id, sectionId)?.answered);

  // 带过来的问题变了就开一轮 (在渲染时比较, 不用 effect). 题目现在是假数据; 以后按这一问检索到的原文出题
  const [seenQuiz, setSeenQuiz] = useState<string | undefined>(undefined);
  if (quiz && quiz !== seenQuiz) {
    setSeenQuiz(quiz);
    setView({
      at: "round",
      scope: { level: "question", name: "From your question", detail: quiz },
      run: Date.now(),
      from: { at: "home" },
    });
  }

  // 章节从文档里来: 还没有就绪的文档时没东西可学, 先说清楚为什么, 给一个去 Documents 的入口
  if (documents.ready === 0) {
    return <NothingToLearn kbId={kbId} waiting={documents.total > 0} />;
  }

  if (view.at === "home") {
    return (
      <ViewIn key="home">
        <LearnHome
          documents={DOCUMENTS}
          unfinished={unfinished}
          preference={preference}
          onPreferenceChange={setPreference}
          onStart={(scope) => start(scope, view)}
          onPractice={(doc, sectionId) => practice(doc, sectionId, view)}
          onOpen={(docId) => setView({ at: "doc", docId })}
        />
      </ViewIn>
    );
  }

  if (view.at === "doc" || view.at === "section") {
    const doc = DOCUMENTS.find((d) => d.id === view.docId) ?? DOCUMENTS[0];
    // 章节是叠在文档页上的抽屉 (只用来看): 目录留在后面, 关上回到原处. 桌面上开练是目录那一行悬停时的 Practice, 手机上在抽屉底部
    const docPlace: Place = { at: "doc", docId: doc.id };
    return (
      // key 只看文档: 开关章节抽屉不重新播放进场动画
      <ViewIn key={`doc-${doc.id}`}>
        <DocView
          doc={doc}
          unfinished={unfinished}
          onBack={() => setView({ at: "home" })}
          onStart={(scope) => start(scope, docPlace)}
          onPractice={(sectionId) => practice(doc, sectionId, docPlace)}
          onOpenSection={(sectionId) => setView({ at: "section", docId: doc.id, sectionId })}
        />
        <SectionDrawer
          doc={doc}
          sectionId={view.at === "section" ? view.sectionId : null}
          askAbout={askAbout}
          onNavigate={(sectionId) => setView({ at: "section", docId: doc.id, sectionId })}
          onClose={() => setView(docPlace)}
          unfinished={unfinished}
          onPractice={(sectionId) => practice(doc, sectionId, docPlace)}
        />
      </ViewIn>
    );
  }

  if (view.at === "round") {
    return (
      <ViewIn key={`round-${view.run}`}>
        <Round
          scope={view.scope}
          preference={preference}
          askAbout={askAbout}
          resumeAt={view.resumeAt}
          onExit={() => setView(view.from)}
          onFinish={(results) => {
            // 做完的是那一轮没做完的: 它就不再是 "没做完" 了
            if (view.resumeAt !== undefined) setUnfinished(null);
            setView({ at: "summary", scope: view.scope, results, from: view.from });
          }}
        />
      </ViewIn>
    );
  }

  return (
    <ViewIn key="summary">
      <Summary
        scope={view.scope}
        results={view.results}
        next={nextAfter(view.scope, (scope) => start(scope, view.from))}
        askAbout={askAbout}
        onAgain={() => start(view.scope, view.from)}
        onDone={() => setView(view.from)}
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

/**
 * 收获页的 "下一步": 练的是某一节时, 推荐同一份文档里后面第一个还没熟的节; 其他情况推荐混合练习
 */
function nextAfter(scope: Scope, start: (scope: Scope) => void): { label: string; start: () => void } | undefined {
  const doc = DOCUMENTS.find((d) => d.title === scope.detail);
  if (doc) {
    const at = doc.sections.findIndex((s) => s.title === scope.name);
    const next = doc.sections.slice(at + 1).find((s) => s.state !== "familiar");
    if (next) return { label: `Next: ${next.title}`, start: () => start(sectionScope(doc, next.id)) };
  }
  if (scope === MIXED) return undefined;
  return { label: "Mixed practice", start: () => start(MIXED) };
}

/**
 * 还没有可学的: 没有文档 (先去上传), 或者文档还在处理 (等一会儿).
 * 和其他标签的空状态一样: 居中, 插画 + 标题 + 一句说明 + 一个按钮
 */
function NothingToLearn({ kbId, waiting }: { kbId: string; waiting: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
      <LearnArt className="w-40" />
      <h2 className="mt-4 text-lg text-ink">{waiting ? "Almost ready to learn" : "Learning starts with your documents"}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-balance text-graphite">
        {waiting
          ? "Your documents are still being processed. Topics to learn will show up here once one is ready."
          : "Upload a file, and we'll sort it into topics you can practice, with every answer checked against it."}
      </p>
      {!waiting && (
        <KbTabLink href={routes.knowledgeBaseTab(kbId, "documents")} className={buttonClasses("primary", "sm", "mt-5")}>
          Upload a file
        </KbTabLink>
      )}
    </div>
  );
}
