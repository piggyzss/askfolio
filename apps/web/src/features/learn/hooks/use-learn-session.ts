"use client";

/**
 * Learn 标签的状态和切换 (界面在 components/learn-panel.tsx): 现在在哪一层 (View), 总览数据, 题型设置,
 * 以及开一轮 / 接着做 / 练一节 / 离开这几个动作. 地址里带来的 ?quiz= / ?report= 也在这里开一轮.
 * 失败交给调用方的 notify (右上角的通知), 总览取不到放进 loadError (面板上说).
 */

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAiConsentGate } from "@/components/consent/ai-consent";
import { useLocale, useT } from "@/components/layout/locale-provider";
import type { LearnRound } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { ErrorCode, errorMessage } from "@askfolio/core/api";
import { fromOverview, type LearnDocument, type TypePreference, type Unfinished, unfinishedAt } from "@askfolio/core/learn";
import type { ActionError } from "@/lib/action-result";
import { loadOverviewAction, loadRoundAction, startRoundAction } from "../actions";
import { reportScope, type Scope, sectionScope } from "@askfolio/core/learn/scope";

/** 首页 / 文档页 (section = 文档页上开着章节抽屉): 一轮结束或退出时回到这里 */
export type Place = { at: "home" } | { at: "doc"; docId: string } | { at: "section"; docId: string; sectionId: string };
export type View =
  | Place
  // 正在开一轮: 后端出 10 道题要几秒 (调模型)
  | { at: "preparing"; scope: Scope; from: Place }
  | { at: "round"; scope: Scope; round: LearnRound; from: Place }
  | { at: "summary"; scope: Scope; round: LearnRound; from: Place };

export type Overview = { documents: LearnDocument[]; unfinished: Unfinished };


/** ready: 处理好的文档有几份; 0 时没东西可学, 不取总览, 也不开带过来的一轮 */
export function useLearnSession(kbId: string, ready: number, notify: (error: ActionError) => void) {
  // 从 Ask 的 "Quiz me on this" 带过来的问题 (地址里的 ?quiz=): 就这一问开一轮. 在浏览器里读 (换标签不回服务器)
  const params = useSearchParams();
  const quiz = params.get("quiz") ?? undefined;
  // 学习报告的「按这份报告练一轮」(地址里的 ?report=): 开一轮自适应的
  const report = params.get("report") ?? undefined;
  const dict = useT();
  const locale = useLocale();
  const { ensure } = useAiConsentGate();
  const t = dict.learn;
  // 题型: 默认自动 (按章节的掌握程度安排); 设置页能改成总是某一种 (每个人一份, 所有知识库通用), 总览里带回来
  const [preference, setPreference] = useState<TypePreference>("auto");
  const [view, setView] = useState<View>({ at: "home" });
  const [overview, setOverview] = useState<Overview | null>(null);
  // 总览取不到: 面板上没别的可显示, 就在面板上说
  const [loadError, setLoadError] = useState<string | null>(null);
  // 网页版的 Learn 只给 App 用户: 后端说「需要 App」时面板换成解锁说明 (LearnLocked), 不当成出错
  const [locked, setLocked] = useState(false);
  const reload = useCallback(async () => {
    const result = await loadOverviewAction(kbId);
    if (result.ok) {
      const next = fromOverview(result.data);
      setOverview(next);
      setPreference(next.preference);
    }
    else if (result.error.code === ErrorCode.LEARN_REQUIRES_APP) setLocked(true);
    else setLoadError(errorMessage(result.error, dict));
  }, [kbId, dict]);

  // 打开标签时取一次总览 (还没有处理好的文档时不用取)
  useEffect(() => {
    if (ready > 0) void reload();
  }, [reload, ready]);

  // 开一轮: 在点击里调后端 (不放进 effect: 开发模式下 effect 会跑两遍, 就开了两轮, 扣两次额度)
  const start = async (scope: Scope, from: Place) => {
    if (!(await ensure("learn"))) return; // 第一次用 AI: 先弹同意 (components/consent)
    setView({ at: "preparing", scope, from });
    const result = await startRoundAction(kbId, {
      level: scope.level,
      document_id: scope.documentId,
      section_id: scope.sectionId,
      question: scope.question,
      report_id: scope.reportId,
      preference,
      locale,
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

  // 先改界面, 再存; 存失败时提示, 这一次照样按新的题型出
  // 带过来的问题: 就这一问开一轮 (同一个问题只开一次)
  const seenQuiz = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!quiz || quiz === seenQuiz.current || ready === 0) return;
    seenQuiz.current = quiz;
    void start({ level: "question", name: t.scope.fromQuestion, detail: quiz, question: quiz }, { at: "home" });
    // start 每次渲染都是新的函数; 只在带过来的问题变了时开一轮
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz, ready]);

  // 带过来的报告: 按它开一轮自适应的 (同一份报告只开一次)
  const seenReport = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!report || report === seenReport.current || ready === 0) return;
    seenReport.current = report;
    // 开好以后地址里去掉 ?report=: 刷新页面不会再开一轮 (开一轮要扣额度).
    // 不能在请求还没回来时改地址: Next.js 把改地址当成一次导航, 进行中的 Server Action 的结果就收不到了
    void start(reportScope(t, report), { at: "home" }).finally(() =>
      window.history.replaceState(null, "", routes.knowledgeBaseTab(kbId, "learn")),
    );
    // 同上: 只在带过来的报告变了时开一轮
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report, ready]);

  return { view, setView, overview, preference, loadError, locked, reload, start, resume, practice, leave };
}
