/**
 * 做题 (Day 18): 一轮 10 道题, 一次一道. 从学习首页的紫色题卡 (接着做 / 开始下一节)、知识库标签上的文档、提问页的「Quiz me」进来,
 * 从底部滑上来, 左上角 × 随时离开 (状态在后端: 下次从首页「继续」接着做).
 *
 *   出题中   开一轮时后端当场出题, 要几秒: Folio + 「正在出题」
 *   做题     头部: × · 练的是什么 · 进度短条 + 第几题; 下面是这一题 (三种题型见 features/practice/steps.tsx)
 *   收获     这一轮弄清楚了什么 (绿勾), 哪里值得再看看 (黄色箭头, 带原文); 全对通关时先整屏放一段彩蛋 (features/practice/celebrate.tsx)
 *   这几块之间换的时候 (出题中 → 每一题 → 收获) 新内容淡入上浮 (ui/motion.tsx 的 Swap)
 *   做完一轮时可能弹系统的评分弹窗 (全对的那轮, 或累计第 3 轮; 每个版本最多一次, 规则在 features/review/rule.ts)
 *
 * 自适应的一轮 (从学习报告「按这份报告练一轮」进来, level=report): 每一步由模型决定 (features/practice/adaptive.tsx)
 *   头部下面一排目标小卡 (代替进度条, 题数不固定); 每题上面 Folio 说一句为什么出这道题;
 *   同一个目标连错两次先出讲解卡; 交完答案下一题在后台准备, 还没好就显示「正在想下一题」并每秒读一次;
 *   收获里多一句「练熟了几个目标」, 主按钮换成「看新的学习报告」(练完后端已经生成了新报告).
 *
 * 和网页的 features/learn/components/round/round.tsx 同一套接口和规则:
 *   每交一次, 后端返回这一轮的新状态; 连点两下 (4090601) 时刷新到后端现在等的那一步.
 * 地址参数: round = 接着做哪一轮; 否则 kb + level (+ doc / section / q) 开新的一轮. title = 头部写的「练的是什么」.
 */

import type { LearnRound, LearnRoundCreate } from "@askfolio/core/api";
import { ErrorCode, isApiError, limitMessage, limitOf, toErrorBody } from "@askfolio/core/api";
import { type RoundStage, watchRound } from "@askfolio/core/sse";
import { type Celebration, fromOverview, goalsResult, isLastQuestion, isPerfectRound, type LearnDocument, modeOfKind, pickCelebration, roundOutcome, type SectionState } from "@askfolio/core/learn";
import { documentScope, mixedScope, nextAfter, sectionScope } from "@askfolio/core/learn/scope";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { answerLearnRound, fixDictation, getLearnOverview, getLearnRound, roundEvents, startLearnRound } from "@/api/client";
import { errorText } from "@/api/error-text";
import { Art } from "@/art/art";
import { GoalsStrip, LessonStep, PreparingNext, TutorNote } from "@/features/practice/adaptive";
import { Celebrate } from "@/features/practice/celebrate";
import { MilestoneCelebration } from "@/features/practice/milestone";
import { StarSheet } from "@/features/stars/sheet";
import { refreshStars, useStarCost, useStars } from "@/features/stars/store";
import { CardStep, ChoiceStep, ExplainStep, type Send } from "@/features/practice/steps";
import { SourceQuote } from "@/features/practice/parts";
import { noteRoundFinished, requestReview } from "@/features/review/prompt";
import { keyboardTaps } from "@/ui/screen";
import { listCard, ResultMark, StatePill, Tile } from "@/ui/blocks";
import { onTile } from "@/ui/on-tile";
import { StarCost } from "@/ui/star";
import { useLocale, useT } from "@/i18n";
import { column, font, iconSize, radius, space, typo, ui } from "@/theme";
import { Button } from "@/ui/button";
import { Swap } from "@/ui/motion";
import { T } from "@/ui/text";
import { RoundButton } from "@/ui/round-button";

type Params = {
  round?: string;
  kb?: string;
  level?: LearnRoundCreate["level"];
  doc?: string;
  section?: string;
  q?: string;
  /** 从学习报告开自适应的一轮: 报告 id (level=report) */
  report?: string;
  /** 练一节时这一节开始前是哪一档 (结束页「在学 → 熟悉」用) */
  state?: string;
  /** 「再来一轮」: 同样的参数再开一轮时换一个值, 让下面的 effect 重新跑 */
  n?: string;
  title?: string;
};

// 收获页 / 彩蛋收起后等多久再弹评分 (先让人看清这一轮的结果)
const REVIEW_DELAY_MS = 1200;

export default function Practice() {
  const t = useT();
  const locale = useLocale();
  const insets = useSafeAreaInsets();
  const p = useLocalSearchParams<Params>();
  const [round, setRound] = useState<LearnRound | null>(null);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  // 第几次尝试: 出题失败点「再试一次」时加一, 下面的 effect 重新开一轮
  const [attempt, setAttempt] = useState(0);
  const stars = useStars();
  const [outOfStars, setOutOfStars] = useState(false);
  const started = useRef(-1);

  // 进来就开始: 接着做 = 读这一轮; 否则开一轮 (题型设置用这个知识库存着的那个, 和网页一样)
  useEffect(() => {
    if (started.current === attempt) return;
    started.current = attempt;
    (async () => {
      try {
        if (p.round) return setRound(await getLearnRound(p.round));
        if (!p.kb) return;
        setRound(
          await startLearnRound(p.kb, {
            level: p.level ?? "mixed",
            document_id: p.doc ?? null,
            section_id: p.section ?? null,
            question: p.q ?? null,
            report_id: p.report ?? null,
            // 题型和每轮题数不传: 后端按这个人的学习设置 (「我的」→ Preferences)
            locale,
          }),
        );
        void refreshStars(); // 开一轮花了 4 颗
      } catch (e) {
        // 网络断了也算能重试; 额度用完这类 (retryable=false) 重试也没用, 不给「再试一次」
        setError({ message: errorText(e, t), retryable: isApiError(e) ? e.retryable : true });
        // 星星不够: 再盖一层「星星在休息」的抽屉 (能直接去加油包)
        if (isApiError(e) && limitOf(e)?.kind === "stars") {
          setOutOfStars(true);
          void refreshStars();
        }
      }
    })();
  }, [attempt, p.round, p.kb, p.level, p.doc, p.section, p.q, p.report, p.n, t, locale]);

  // 自适应: 交完答案下一步在后台准备 (模型在想下一题), 返回里 preparing=true.
  // 用户看批改的时候它在跑; 订阅推送 (SSE): 准备到哪一步推过来 (stage), 好了推最终状态, 马上换上.
  // 断了 / 等太久自己重连 (watchRound, 和网页共用)
  const roundId = round?.id;
  const preparing = round?.preparing ?? false;
  const index = round?.index;
  const [prepStage, setPrepStage] = useState<RoundStage | null>(null);
  useEffect(() => {
    if (!roundId || !preparing) return;
    const controller = new AbortController();
    setPrepStage(null);
    const connect = async (signal: AbortSignal) => {
      const res = await roundEvents(roundId, signal);
      if (!res.ok || !res.body) return toErrorBody(await res.json().catch(() => null), res.status);
      return res.body;
    };
    void watchRound(connect, setPrepStage, controller.signal).then((got) => {
      if (controller.signal.aborted || got === null) return;
      if (!("status" in got)) return setError({ message: limitMessage(got, t), retryable: false });
      setRound(got);
    });
    return () => controller.abort();
  }, [roundId, preparing, index, t]);

  // 全对通关: 做完的这一刻放一次彩蛋 (随机挑一段动图), 点「看看这一轮的收获」收起来
  const [scene, setScene] = useState<Celebration | null>(null);
  const celebrated = useRef(false);
  useEffect(() => {
    if (round?.status !== "finished" || celebrated.current || !isPerfectRound(round.summary)) return;
    celebrated.current = true;
    setScene(pickCelebration());
  }, [round]);

  // 请用户评分 (features/review): 在这页上做完一轮时记一笔; 该问时, 有整屏 (全对彩蛋、里程碑) 的等最后一屏收起来再弹, 否则收获页出来一会儿再弹
  // 只算「在这页上从没做完变成做完」的, 打开一轮已经做完的不算
  const sawOpen = useRef(false);
  const reviewNoted = useRef(false);
  const reviewAfterScreens = useRef(false);
  useEffect(() => {
    if (!round) return;
    if (round.status !== "finished") {
      sawOpen.current = true;
      return;
    }
    if (!sawOpen.current || reviewNoted.current) return;
    reviewNoted.current = true;
    const perfect = isPerfectRound(round.summary);
    if (!noteRoundFinished(perfect)) return;
    if (perfect || round.milestone) {
      reviewAfterScreens.current = true;
      return;
    }
    const timer = setTimeout(() => void requestReview(), REVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [round]);
  const reviewNow = () => {
    if (!reviewAfterScreens.current) return;
    reviewAfterScreens.current = false;
    setTimeout(() => void requestReview(), REVIEW_DELAY_MS);
  };
  const closeCelebration = () => {
    setScene(null);
    if (!round?.milestone) reviewNow();
  };
  // 里程碑 (答满 100 题这类): 做完时整屏庆祝, 全对彩蛋收起之后再出来; 看过一次就不再出
  const [milestoneSeen, setMilestoneSeen] = useState(false);
  const closeMilestone = () => {
    setMilestoneSeen(true);
    reviewNow();
  };
  const milestone = round?.status === "finished" && scene === null && !milestoneSeen ? (round.milestone ?? null) : null;

  // 讲解卡的「懂了，继续」: 和交答案同一个接口, lesson=true
  const ack = async () => {
    if (!round) return;
    setError(null);
    try {
      setRound(await answerLearnRound(round.id, { index: round.index, follow_up: false, lesson: true, answer: "ok" }));
    } catch (e) {
      setError({ message: errorText(e, t), retryable: true });
    }
  };

  const send: Send = async (answer, followUp = false) => {
    if (!round) return null;
    setError(null);
    try {
      return await answerLearnRound(round.id, { index: round.index, follow_up: followUp, lesson: false, answer });
    } catch (e) {
      if (isApiError(e, ErrorCode.ROUND_ANSWER_CONFLICT)) {
        // 这一步已经交过了 (连点两下, 另一台设备): 刷新到后端现在等的那一步
        const fresh = await getLearnRound(round.id).catch(() => null);
        if (fresh) setRound(fresh);
      }
      setError({ message: errorText(e, t), retryable: true });
      return null;
    }
  };

  const title = p.title ?? "";
  const finished = round?.status === "finished";
  const adaptive = round?.mode === "adaptive" || p.level === "report";
  // 现在是哪一块 (换块时淡入上浮; 追问还是同一道题, 不算换)
  const stage = !round ? (error ? "failed" : "preparing") : finished ? "summary" : round.preparing ? `next-${round.index}` : round.lesson ? `lesson-${round.index}` : `q-${round.question?.id}`;

  return (
    // 白底: 批改是对话, 浅灰的气泡要放在白底上才看得出来 (和网页一样)
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ui.card }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {/* 头部: × · 练的是什么 · 进度 */}
      <View style={{ ...column, paddingTop: insets.top + space[2], paddingHorizontal: space[4], paddingBottom: space[2], flexDirection: "row", alignItems: "center", gap: space[3] }}>
        <RoundButton icon="x" label={t.learn.round.end} tone="paper" />
        <T variant="body" numberOfLines={1} style={{ flex: 1, fontFamily: font.medium }}>{title}</T>
        {round && !finished && round.mode !== "adaptive" ? <Progress done={round.index} total={round.total} /> : null}
      </View>
      {round && !finished && round.mode === "adaptive" && round.goals.length > 0 && (
        <View style={{ ...column, paddingHorizontal: space[4], paddingBottom: space[3] }}>
          <GoalsStrip goals={round.goals} current={(round.question ?? round.lesson)?.section_id} />
        </View>
      )}

      <ScrollView {...keyboardTaps} contentContainerStyle={{ ...column, paddingHorizontal: space[5], paddingBottom: insets.bottom + space[10] }}>
        <Swap id={stage}>
        {!round && !error && <Preparing scope={title} adaptive={adaptive} />}
        {!round && error && (
          <Failed
            message={error.message}
            onRetry={error.retryable ? () => {
              setError(null);
              setAttempt((n) => n + 1);
            } : undefined}
          />
        )}
        {round && !finished && round.preparing && <PreparingNext stage={prepStage} />}
        {round && !finished && !round.preparing && round.lesson && (
          <>
            <TutorNote note={round.note} />
            <LessonStep
              key={`lesson-${round.index}`}
              lesson={round.lesson}
              goal={round.goals.find((g) => g.section_id === round.lesson?.section_id)?.title ?? title}
              onAck={ack}
            />
          </>
        )}
        {round && !finished && !round.preparing && !round.lesson && <Step round={round} send={send} setRound={setRound} />}
        {round && finished && <Summary round={round} title={title} params={p} />}
        </Swap>
        {round && error && <T variant="small" color={ui.danger} style={{ marginTop: space[3] }}>{error.message}</T>}
      </ScrollView>
      <Celebrate scene={scene} total={round?.summary?.total ?? 0} name={title} onDone={closeCelebration} />
      <MilestoneCelebration milestone={milestone} onDone={closeMilestone} />
      <StarSheet
        open={outOfStars}
        onClose={() => setOutOfStars(false)}
        balance={stars}
        onPacks={() => {
          setOutOfStars(false);
          router.push("/packs");
        }}
      />
    </KeyboardAvoidingView>
  );
}

/** 这一题: 按题型换; key = 题目 id, 换题时输入和选项回到空的 (追问还是同一道题, 不换) */
function Step({ round, send, setRound }: { round: LearnRound; send: Send; setRound: (r: LearnRound) => void }) {
  const t = useT().learn;
  const q = round.question;
  if (!q) return null;
  const mode = modeOfKind[q.kind];
  const eyebrow = `${t.round.question(round.index + 1)} · ${t.modes[mode].label}`;
  const adaptive = round.mode === "adaptive";
  const last = isLastQuestion(round); // 自适应的一轮没有「最后一题」
  // 看完批改去下一题 (做完了就是收获: status 变成 finished, 页面自己换)
  const advance = (next: LearnRound) => setRound(next);
  const note = adaptive ? <TutorNote note={round.note} /> : null;
  if (q.kind === "choice") return <>{note}<ChoiceStep key={q.id} eyebrow={eyebrow} question={q} last={last} send={send} advance={advance} /></>;
  if (q.kind === "explain")
    return <>{note}<ExplainStep key={q.id} eyebrow={eyebrow} question={q} last={last} send={send} advance={advance} followUp={round.follow_up} onFollowUp={setRound} index={round.index} polish={(text) => fixDictation(round.id, text)} /></>;
  return <>{note}<CardStep key={q.id} eyebrow={eyebrow} question={q} send={send} advance={advance} /></>;
}

/** 进度: 一条圆头长条 (做到哪品牌紫) + 2/10 */
function Progress({ done, total }: { done: number; total: number }) {
  const t = useT().learn.round;
  return (
    <View accessibilityLabel={t.progress(done + 1, total)} style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
      <View style={{ width: 120, height: 8, borderRadius: radius.pill, backgroundColor: ui.paper }}>
        <View style={{ width: `${Math.round(((done + 1) / Math.max(total, 1)) * 100)}%`, height: 8, borderRadius: radius.pill, backgroundColor: ui.brand }} />
      </View>
      <T variant="eyebrow" style={{ ...typo[11] }}>{`${done + 1}/${total}`}</T>
    </View>
  );
}

/** 出题中: Folio 轻轻上下浮 + 一句「正在出题」 */
function Preparing({ scope, adaptive }: { scope: string; adaptive: boolean }) {
  const t = useT().learn.preparing;
  // 从报告开的一轮: 「读你的学习报告，定几个目标，再出第一题」
  const copy = adaptive ? { title: t.report.title, text: t.report.text } : { title: t.title, text: t.text(scope) };
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const half = { duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true };
    const loop = Animated.loop(Animated.sequence([Animated.timing(bob, { toValue: 1, ...half }), Animated.timing(bob, { toValue: 0, ...half })]));
    loop.start();
    return () => loop.stop();
  }, [bob]);
  return (
    <View style={{ minHeight: 480, alignItems: "center", justifyContent: "center", paddingHorizontal: space[2] }}>
      <Animated.View style={{ transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }}>
        <Art name="learn" width={150} />
      </Animated.View>
      <T variant="section" style={{ marginTop: space[6], textAlign: "center" }}>{copy.title}</T>
      <T variant="small" style={{ marginTop: space[1.5], ...typo[15], textAlign: "center" }}>{copy.text}</T>
    </View>
  );
}

/** 开不了这一轮 (出题失败, 额度用完...): 能重试的, 主按钮是「再试一次」, Done 退成下面的灰字 */
function Failed({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useT();
  return (
    <View style={{ minHeight: 420, alignItems: "center", justifyContent: "center", paddingHorizontal: space[2] }}>
      <Art name="emptyBox" width={130} />
      <T variant="body" style={{ marginTop: space[5], textAlign: "center" }}>{message}</T>
      <View style={{ marginTop: space[4], alignItems: "center", gap: space[1.5] }}>
        {onRetry ? (
          <>
            <Button label={t.learn.round.tryAgain} height={44} onPress={onRetry} />
            <Button variant="plain" label={t.learn.summary.done} height={40} onPress={() => router.back()} />
          </>
        ) : (
          <Button variant="outline" label={t.learn.summary.done} height={44} onPress={() => router.back()} />
        )}
      </View>
    </View>
  );
}

/**
 * 一轮结束: 这一轮的收获 (2026-12-02 定稿 E2, 和网页 features/learn/components/round/summary.tsx 一样). 不是成绩单:
 *   结果卡 (薄荷绿方块): 练的是一节时档位怎么变了 (在学 → 熟悉) + 下一档的门槛 (core 的 roundOutcome)
 *   收获: 弄清楚的 (绿勾), 值得再看的 (黄色箭头, 带原文)
 *   下一步两块方块: 下一节 (紫, 4★; core 的 nextAfter; 从报告开的一轮是「看更新后的报告」) / 去问问没弄清的 (黄)
 *   最下面一行: 再来一轮 · 4★ / 完成
 */
function Summary({ round, title, params }: { round: LearnRound; title: string; params: Params }) {
  const t = useT();
  const l = t.learn;
  const r = l.summary.result;
  const cost = useStarCost("learn");
  const s = round.summary ?? { right: 0, total: 0, understood: [], review: [], section_state: null };
  const section = params.level === "section";
  const outcome = roundOutcome(section ? (params.state as SectionState | undefined) : null, section ? s.section_state : null);
  const goals = round.mode === "adaptive" ? goalsResult(round.goals) : null;
  const adaptive = round.mode === "adaptive";

  // 下一节: 学习总览取一次 (这一轮之后的状态), 规则和网页一样 (core 的 nextAfter)
  const [docs, setDocs] = useState<LearnDocument[] | null>(null);
  useEffect(() => {
    getLearnOverview(round.kb_id)
      .then((o) => setDocs(fromOverview(o).documents))
      .catch(() => setDocs([]));
  }, [round.kb_id]);
  const doc = docs?.find((d) => d.id === params.doc);
  const scope = doc && section && params.section ? sectionScope(doc, params.section) : doc && params.level === "document" ? documentScope(doc, l) : mixedScope(l);
  const next = docs && !adaptive ? nextAfter(docs, scope, l) : undefined;

  const headline =
    outcome.kind === "up" ? r.up : outcome.kind === "same" ? r.same(l.states[outcome.after]) : outcome.kind === "down" ? r.down : outcome.kind === "now" ? r.now(l.states[outcome.after]) : r.none;
  const sub =
    outcome.kind !== "none"
      ? r.next[outcome.next]
      : goals
        ? `${l.summary.goals(goals.known, goals.total)}${goals.later.length ? l.summary.goalsLater(goals.later.join(" · ")) : ""}`
        : r.counts(s.understood.length, s.review.length);

  const goNext = () => {
    if (!next) return;
    const n = next.scope;
    router.replace({
      pathname: "/practice",
      params: n.level === "section" ? { kb: round.kb_id, level: "section", doc: n.documentId, section: n.sectionId, state: n.state, title: n.name } : { kb: round.kb_id, level: "mixed", title: n.name },
    });
  };
  // 再来一轮: 同样的范围再开一轮 (开始前的档位就是现在的); 从别处接着做的一轮 (只有 round id) 不知道范围, 不给
  const again = params.level && params.kb ? () => router.replace({ pathname: "/practice", params: { ...params, round: undefined, state: s.section_state ?? params.state, n: String(Date.now()) } }) : null;
  const askMissed = s.review[0] ? () => router.navigate({ pathname: "/ask", params: { ask: l.ask.explainMore(s.review[0].takeaway) } }) : null;

  return (
    <View style={{ marginTop: space[3] }}>
      <T variant="display">{l.summary.title}</T>

      {/* 结果卡 */}
      <View style={{ marginTop: space[4] }}>
        <Tile color="mint" padding={18}>
          <T variant="small" color={onTile.sub} numberOfLines={1} style={{ ...typo[12], marginRight: 90 }}>{l.summary.roundDone(title)}</T>
          {(outcome.kind === "up" || outcome.kind === "same" || outcome.kind === "down") && (
            <View style={{ marginTop: space[3], flexDirection: "row", alignItems: "center", gap: space[1.5] }}>
              <StatePill state={outcome.before} />
              <Feather name="arrow-right" size={iconSize[14]} color={onTile.ink} />
              <StatePill state={outcome.after} />
            </View>
          )}
          {outcome.kind === "now" && (
            <View style={{ marginTop: space[3], flexDirection: "row" }}>
              <StatePill state={outcome.after} />
            </View>
          )}
          <T variant="body" color={onTile.ink} style={{ marginTop: space[3], marginRight: 76, ...typo[22], fontFamily: font.regular }}>{headline}</T>
          <T variant="small" color={onTile.sub} style={{ marginTop: space[1], marginRight: 76, ...typo[13] }}>{sub}</T>
          <View pointerEvents="none" style={{ position: "absolute", right: space[4], bottom: space[3] }}>
            <Art name={outcome.kind === "up" || outcome.kind === "now" ? "folio_mint_wow" : "folio_mint_happy"} width={60} />
          </View>
        </Tile>
      </View>

      {/* 收获 */}
      <View style={{ marginTop: space[3], gap: space[2] }}>
        {s.understood.map((takeaway, i) => (
          <View key={`u${i}`} style={{ ...listCard, flexDirection: "row", gap: space[2], padding: space[3] }}>
            <ResultMark right />
            <T variant="body" style={{ flex: 1 }}>{takeaway}</T>
          </View>
        ))}
        {s.review.map((item, i) => (
          <View key={`r${i}`} style={{ ...listCard, flexDirection: "row", gap: space[2], padding: space[3] }}>
            <ResultMark right={false} />
            <View style={{ flex: 1, gap: space[2] }}>
              <T variant="body">
                <T variant="body" color={ui.graphite}>{l.summary.worthAnotherLook}</T>
                {item.takeaway}
              </T>
              {item.sources.map((src, j) => (
                <SourceQuote key={j} index={j + 1} source={src} />
              ))}
            </View>
          </View>
        ))}
      </View>

      {/* 下一步: 两块方块 */}
      <View style={{ marginTop: space[3], flexDirection: "row", gap: space[3] }}>
        {adaptive ? (
          <NextTile color="lilac" art="learn" eyebrow={l.summary.reportTile} title={l.summary.seeReport} onPress={() => router.replace({ pathname: "/report", params: { kb: round.kb_id } })} />
        ) : (
          next && <NextTile color="lilac" art="learn" eyebrow={next.scope.level === "mixed" ? l.summary.mixedTile : l.summary.nextTile} title={next.scope.level === "mixed" ? l.summary.mixed : next.scope.name} cost={cost} onPress={goNext} />
        )}
        {askMissed && <NextTile color="butter" art="ask" eyebrow={l.summary.askTile} title={l.summary.askGo} onPress={askMissed} />}
      </View>

      <View style={{ marginTop: space[3], flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: space[1] }}>
        {again && !adaptive ? (
          <Pressable accessibilityRole="button" onPress={again} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
            <T variant="small" style={{ ...typo[15] }}>{l.summary.again}</T>
            {cost !== null && <StarCost n={cost} color={ui.graphite} />}
          </Pressable>
        ) : (
          <View />
        )}
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
          <T variant="small" style={{ ...typo[15] }}>{l.summary.done}</T>
        </Pressable>
      </View>
    </View>
  );
}

/** 结束页的下一步方块: 小字 + 大字 + 左下角黑色圆箭头 (开新的一轮再标几颗星星) + 右下角插画 */
function NextTile({ color, art, eyebrow, title, cost = null, onPress }: { color: "lilac" | "butter"; art: "learn" | "ask"; eyebrow: string; title: string; cost?: number | null; onPress: () => void }) {
  return (
    <Tile color={color} height={128} padding={14} style={{ flex: 1 }} onPress={onPress} accessibilityLabel={`${eyebrow} · ${title}`}>
      <T variant="small" color={onTile.sub} numberOfLines={1} style={{ ...typo[12] }}>{eyebrow}</T>
      <T variant="body" color={onTile.ink} numberOfLines={1} style={{ marginTop: space[0.5], ...typo[18] }}>{title}</T>
      <View style={{ position: "absolute", left: 14, bottom: 14, flexDirection: "row", alignItems: "center", gap: space[1.5] }}>
        <View style={{ width: 34, height: 34, borderRadius: radius.pill, backgroundColor: onTile.fill, alignItems: "center", justifyContent: "center" }}>
          <Feather name="arrow-right" size={iconSize[16]} color={onTile.onFill} />
        </View>
        {cost !== null && (
          <View style={{ height: 24, justifyContent: "center", paddingHorizontal: space[2], borderRadius: radius.pill, backgroundColor: onTile.card }}>
            <StarCost n={cost} color={onTile.ink} />
          </View>
        )}
      </View>
      <View pointerEvents="none" style={{ position: "absolute", right: -14, bottom: -12 }}>
        <Art name={art} width={100} />
      </View>
    </Tile>
  );
}
