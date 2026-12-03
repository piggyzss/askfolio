"use client";

/**
 * Learn 标签 (学习链路的第三步). 学习单位是 文档 → 章节 (见 docs/ideas/learn/learning-loop.md 第三节).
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
 *
 * 这个文件只管 "现在显示哪一层"; 状态和动作 (取总览, 开一轮, 接着做...) 在 hooks/use-learn-session.ts,
 * 练习范围怎么拼在 @askfolio/core/learn/scope (手机也用), 出题时的等待画面在 preparing.tsx.
 */

import { useStarsDialog } from "@/components/stars/stars-dialog";
import { StarCostProvider } from "./star-cost";
import { useCallback, useState } from "react";
import { LearnArt } from "@/components/illustrations/scenes";
import { LearnLocked } from "./learn-locked";
import { KbTabLink } from "@/components/layout/kb-nav";
import { useFeatures } from "@/components/layout/features-provider";
import { useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Toast, type ToastTone } from "@/components/ui/toast";
import { routes } from "@/lib/routes";
import { type DocumentSummary, libraryBlocker } from "@askfolio/core/documents";
import { limitNotice, limitOf } from "@askfolio/core/api";
import type { ActionError } from "@/lib/action-result";
import { type Place, useLearnSession } from "../hooks/use-learn-session";
import { nextAfter, resumeScope, whereOf } from "@askfolio/core/learn/scope";
import { DocView } from "./home/doc-view";
import { LearnHome } from "./home/home";
import { Preparing } from "./round/preparing";
import { Round } from "./round/round";
import { SectionDrawer } from "./home/section-drawer";
import { Summary } from "./round/summary";

/**
 * 操作失败 (开一轮, 接着做, 存题型) 用右上角的通知说, 不占面板: 面板上该显示什么还显示什么.
 * 免费轮次用完是 "警告" (黄色: 不是出错, 明天就恢复), 其他是 "出错" (红色).
 * 通知挂在最外层: 换页 (首页 → 文档页) 时不会因为重新挂载又弹一次
 */
export function LearnPanel(props: { kbId: string; documents: DocumentSummary; starCost?: number | null }) {
  const dict = useT();
  const { upgrade_offer } = useFeatures();
  const [notice, setNotice] = useState<{ id: number; message: string; tone: ToastTone; upgrade: boolean } | null>(null);
  const openStars = useStarsDialog();
  const notify = useCallback(
    (error: ActionError) => {
      // 星星不够: 打开星星弹窗 (用完了是「星星在休息」+ 倒计时), 不只是一行字
      const hit = limitOf(error);
      if (hit?.kind === "stars") return openStars(hit.needed);
      const { text, upgrade } = limitNotice(error, dict, upgrade_offer);
      setNotice({ id: Date.now(), message: text, tone: limitOf(error) ? "warning" : "error", upgrade });
    },
    [dict, upgrade_offer, openStars],
  );
  return (
    <StarCostProvider value={props.starCost ?? null}>
      <LearnViews {...props} notify={notify} />
      <Toast
        id={notice?.id}
        message={notice?.message}
        tone={notice?.tone}
        action={notice?.upgrade ? { label: dict.errors.limits.upgrade, href: routes.upgrade } : null}
      />
    </StarCostProvider>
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
  const t = useT().learn;
  const { view, setView, overview, preference, loadError, locked, reload, start, resume, practice, leave } = useLearnSession(kbId, summary.ready, notify);
  // "去问一问": 跳到 Ask 标签, 把要问的填进提问框 (?ask=)
  const askAbout = (text: string) => routes.knowledgeBaseTab(kbId, "ask", { ask: text });

  // 章节从文档里来: 还没有就绪的文档时没东西可学, 先说清楚为什么, 给一个去 Documents 的入口
  const blocker = libraryBlocker(summary); // 空的 / 处理中 / 都失败 (规则在 core, 和提问页、手机一样)
  if (blocker) {
    return <NothingToLearn kbId={kbId} waiting={blocker === "indexing"} />;
  }

  if (locked) return <LearnLocked redirectTo={routes.knowledgeBaseTab(kbId, "learn")} />;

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
    const next = nextAfter(overview?.documents ?? [], view.scope, t);
    return (
      <ViewIn key="summary">
        <Summary
          scope={view.scope}
          round={view.round}
          next={next && { label: next.label, start: () => start(next.scope, view.from) }}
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
          kbId={kbId}
          documents={overview.documents}
          unfinished={unfinished}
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
