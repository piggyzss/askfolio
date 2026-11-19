/**
 * 三种题型 (和网页 features/learn/components 的 choice-step / explain-step / card-step 同一套流程):
 *   选择题       选一个 → 检查 → 后端判 → 对 / 不对 + 讲解 + 原文 → 下一题 (正确答案交了才知道)
 *   用自己的话讲 写一段 (或者点麦克风说, 见 ui/mic.tsx) → 后端批改: 讲全了 → 讲解; 漏了要点 → 讲到了什么, 漏了什么 + 追问一次 → 讲解
 *   闪卡         点卡片翻面 (背面随题给) → 自己说记得怎么样 → 下一张 (没有批改要看)
 * 每交一次, 后端返回这一轮的新状态: feedback 是刚交的这道题的批改, question 是下一题.
 * 先显示批改, 用户点「下一题」才换.
 */

import type { LearnFollowUp, LearnQuestion, LearnRound } from "@askfolio/core/api";
import { Feather } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, Text as Text2, TextInput, View } from "react-native";
import { Art, folio } from "@/art/art";
import { useT } from "@/i18n";
import { font, shadow, ui } from "@/theme";
import { Button } from "@/ui/button";
import { MicButton, speechAvailable } from "@/ui/mic";
import { CitedText, Explanation, Footer, Mark, PromptText, QuestionCard, SlowHint, SourceQuote } from "./parts";

/** 交一次答案: 返回这一轮的新状态; 出错返回 null (错误由做题页显示) */
export type Send = (answer: string, followUp?: boolean) => Promise<LearnRound | null>;

type StepProps = { eyebrow: string; question: LearnQuestion; last: boolean; send: Send; advance: (next: LearnRound) => void };

const INPUT = {
  minHeight: 120,
  padding: 14,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: ui.line,
  backgroundColor: ui.card,
  fontSize: 15,
  lineHeight: 22,
  fontFamily: font.regular,
  color: ui.ink,
  textAlignVertical: "top",
} as const;

export function ChoiceStep({ eyebrow, question, last, send, advance }: StepProps) {
  const t = useT().learn;
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LearnRound | null>(null);
  const feedback = result?.feedback;
  const answer = feedback ? Number(feedback.correct_answer) : null;

  async function submit(value: string, skip = false) {
    setBusy(true);
    const next = await send(value);
    setBusy(false);
    if (!next) return;
    if (skip) advance(next);
    else setResult(next);
  }

  return (
    <>
      <QuestionCard eyebrow={eyebrow}>
        <PromptText>{question.prompt}</PromptText>
      </QuestionCard>
      <View accessibilityRole="radiogroup" style={{ marginTop: 18, gap: 8 }}>
        {(question.choices ?? []).map((c, i) => {
          const isAnswer = i === answer;
          const isPicked = i === picked;
          const checked = Boolean(feedback);
          // 判过之后: 正确答案绿色; 选错的那个变灰划掉; 没判: 选中的墨色边框
          const border = checked ? (isAnswer ? ui.ok : ui.line) : isPicked ? ui.ink : ui.line;
          const bg = checked && isAnswer ? "#effaf4" : ui.card;
          return (
            <Pressable
              key={i}
              accessibilityRole="radio"
              accessibilityState={{ selected: isPicked, disabled: checked }}
              disabled={checked || busy}
              onPress={() => setPicked(i)}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, paddingHorizontal: 14, borderRadius: 14, borderWidth: isPicked && !checked ? 1.5 : 1, borderColor: border, backgroundColor: bg }}
            >
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: checked && isAnswer ? ui.ok : !checked && isPicked ? ui.ink : ui.paper,
                  borderWidth: (checked && isAnswer) || (!checked && isPicked) ? 0 : 1,
                  borderColor: ui.line,
                }}
              >
                {checked && isAnswer ? (
                  <Feather name="check" size={14} color="#fff" />
                ) : (
                  <T2 color={!checked && isPicked ? "#fff" : ui.graphite}>{String.fromCharCode(65 + i)}</T2>
                )}
              </View>
              <CitedText text={c} color={checked && !isAnswer ? ui.soft : ui.ink} />
            </Pressable>
          );
        })}
      </View>
      {feedback && result ? (
        <Explanation right={feedback.right} lead={feedback.right ? t.choice.right : t.choice.wrong} feedback={feedback} last={last} onNext={() => advance(result)} />
      ) : (
        <Footer>
          <Button variant="plain" label={t.round.skip} height={40} disabled={busy} onPress={() => submit("", true)} />
          <Button label={t.choice.check} height={44} busy={busy} disabled={picked === null || busy} onPress={() => submit(String(picked))} />
        </Footer>
      )}
    </>
  );
}

export function ExplainStep({ eyebrow, question, last, send, advance, followUp, onFollowUp, index, polish }: StepProps & {
  /** 语音作答说完后的校对 (对照这道题的原文改掉听错的字) */
  polish?: (text: string) => Promise<string>;
  /** 后端在等这道题的追问回答 (刷新回来也还在追问) */
  followUp?: LearnFollowUp | null;
  onFollowUp: (round: LearnRound) => void;
  /** 这道题在这一轮里的序号 (判断返回的是不是同一道题的追问) */
  index: number;
}) {
  const t = useT().learn.explain;
  const [answer, setAnswer] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LearnRound | null>(null);
  const feedback = result?.feedback;

  async function submit(value: string, isReply: boolean, skip = false) {
    setBusy(true);
    const next = await send(value, isReply);
    setBusy(false);
    if (!next) return;
    if (skip) advance(next);
    else if (!isReply && next.follow_up && next.index === index) onFollowUp(next);
    else setResult(next);
  }

  const covered = followUp?.covered ?? feedback?.covered;
  const missing = followUp?.missing ?? (feedback && !feedback.right ? feedback.missing : null);
  const started = Boolean(followUp || feedback);

  return (
    <>
      <QuestionCard eyebrow={eyebrow}>
        <PromptText>{question.prompt}</PromptText>
      </QuestionCard>
      {!started ? (
        <>
          <View style={{ marginTop: 18 }}>
            <TextInput
              value={answer}
              onChangeText={setAnswer}
              multiline
              placeholder={t.placeholder}
              placeholderTextColor={ui.soft}
              accessibilityLabel={t.answerLabel}
              editable={!busy}
              style={[INPUT, speechAvailable && { paddingBottom: 52 }]}
            />
            {/* 语音作答: 系统识别, 字填进输入框, 能改了再交 */}
            <View style={{ position: "absolute", right: 10, bottom: 10 }}>
              <MicButton value={answer} onChange={setAnswer} disabled={busy} label={t.speak} prompt={question.prompt} polish={polish} />
            </View>
          </View>
          <Footer>
            <Button variant="plain" label={t.notSure} height={40} disabled={busy} onPress={() => submit("", false, true)} />
            <Button label={t.submit} height={44} busy={busy} disabled={!answer.trim() || busy} onPress={() => submit(answer, false)} />
          </Footer>
          <SlowHint active={busy} />
        </>
      ) : (
        <View style={{ marginTop: 18, gap: 12 }}>
          {covered ? (
            <Row right label={t.covered}>
              <CitedText text={covered} size={14} />
            </Row>
          ) : null}
          {missing ? (
            <Row right={false} label={t.missing}>
              <CitedText text={missing} size={14} />
            </Row>
          ) : null}
          {feedback && result ? (
            <Explanation right={feedback.right} lead={feedback.right ? t.gotIt : t.missingPiece} feedback={feedback} last={last} onNext={() => advance(result)} />
          ) : followUp ? (
            <View style={{ padding: 14, borderRadius: 14, backgroundColor: ui.tab.lilac }}>
              <T2 color={ui.brand} mono>{t.followUp}</T2>
              <View style={{ marginTop: 6 }}>
                <CitedText text={followUp.question} />
              </View>
              <View style={{ marginTop: 10 }}>
                <TextInput
                  value={reply}
                  onChangeText={setReply}
                  multiline
                  placeholder={t.followUpPlaceholder}
                  placeholderTextColor={ui.soft}
                  accessibilityLabel={t.followUpLabel}
                  editable={!busy}
                  style={[INPUT, { minHeight: 80 }, speechAvailable && { paddingBottom: 52 }]}
                />
                <View style={{ position: "absolute", right: 10, bottom: 10 }}>
                  <MicButton value={reply} onChange={setReply} disabled={busy} label={t.speak} prompt={followUp.question} polish={polish} />
                </View>
              </View>
              <Footer>
                <Button variant="plain" label={t.skipFollowUp} height={40} disabled={busy} onPress={() => submit("", true)} />
                <Button label={t.answer} height={44} busy={busy} disabled={!reply.trim() || busy} onPress={() => submit(reply, true)} />
              </Footer>
              <SlowHint active={busy} onTint />
            </View>
          ) : null}
        </View>
      )}
    </>
  );
}

// 自评的三个按钮: 记不得 / 差一点 / 记得 (Folio 的三种表情)
const RATINGS = [
  { mood: "sad", knew: false },
  { mood: "happy", knew: false },
  { mood: "wow", knew: true },
] as const;

export function CardStep({ eyebrow, question, send, advance }: Omit<StepProps, "last">) {
  const t = useT().learn.cards;
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);

  async function rate(knew: boolean) {
    setBusy(true);
    const next = await send(knew ? "knew" : "again");
    setBusy(false);
    if (next) advance(next);
  }

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={flipped ? t.showQuestion : t.showAnswer} onPress={() => setFlipped(!flipped)}>
        {flipped ? (
          // 背面: 白卡 (和页面的卡片同一种), 后面也露出两张浅紫的
          <View style={{ marginTop: 26 }}>
            <View style={{ position: "absolute", inset: 0, borderRadius: 22, backgroundColor: ui.deck.back, transform: [{ translateY: -20 }, { rotate: "3.5deg" }, { scale: 0.92 }] }} />
            <View style={{ position: "absolute", inset: 0, borderRadius: 22, backgroundColor: ui.deck.middle, transform: [{ translateY: -10 }, { rotate: "-2.5deg" }, { scale: 0.96 }] }} />
            <View style={{ minHeight: 200, borderRadius: 22, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line, padding: 20, boxShadow: shadow.card }}>
              <T2 mono color={ui.graphite}>{t.answer}</T2>
              <View style={{ marginTop: 10 }}>
                <CitedText text={question.back ?? ""} size={17} />
              </View>
              <View style={{ marginTop: "auto", paddingTop: 14 }}>
                <T2 color={ui.soft}>{t.seeQuestion}</T2>
              </View>
            </View>
          </View>
        ) : (
          <QuestionCard eyebrow={eyebrow} minHeight={200}>
            <PromptText>{question.prompt}</PromptText>
            <View style={{ marginTop: 18, flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Feather name="rotate-cw" size={13} color="rgba(255,255,255,0.75)" />
              <T2 color="rgba(255,255,255,0.75)">{t.tapToSee}</T2>
            </View>
          </QuestionCard>
        )}
      </Pressable>

      {flipped ? (
        <View style={{ marginTop: 18 }}>
          <View style={{ gap: 8 }}>
            {question.sources.map((s, i) => (
              <SourceQuote key={s.name + i} index={i + 1} source={s} />
            ))}
          </View>
          <T2 color={ui.graphite} style={{ marginTop: 18, textAlign: "center" }}>{t.howWell}</T2>
          <View style={{ marginTop: 10, flexDirection: "row", gap: 8 }}>
            {RATINGS.map((r) => (
              <Pressable
                key={r.mood}
                accessibilityRole="button"
                disabled={busy}
                onPress={() => rate(r.knew)}
                style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 6, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: ui.line, backgroundColor: ui.card, opacity: busy ? 0.5 : pressed ? 0.7 : 1 })}
              >
                <Art name={folio("lilac", r.mood)} width={26} />
                <T2 color={ui.ink}>{t.ratings[r.mood]}</T2>
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <Footer>
          <Button variant="plain" label={t.skip} height={40} disabled={busy} onPress={() => rate(false)} />
          <T2 color={ui.soft} style={{ flex: 1, textAlign: "right" }}>{t.thinkFirst}</T2>
        </Footer>
      )}
    </>
  );
}

/** 讲到了 / 漏了 的一行: 小圆标 + 一行小字标题 + 内容 */
function Row({ right, label, children }: { right: boolean; label: string; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: 10, padding: 14, borderRadius: 14, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line }}>
      <Mark right={right} />
      <View style={{ flex: 1 }}>
        <T2 color={ui.graphite}>{label}</T2>
        <View style={{ marginTop: 4 }}>{children}</View>
      </View>
    </View>
  );
}

/** 小字 (13px); mono = 等宽大写 */
function T2({ children, color, mono, style }: { children: React.ReactNode; color?: string; mono?: boolean; style?: object }) {
  return (
    <Text2 style={[{ fontSize: mono ? 10.5 : 13, lineHeight: mono ? 15 : 18, fontFamily: mono ? font.mono : font.regular, color: color ?? ui.graphite, letterSpacing: mono ? 0.9 : 0, textTransform: mono ? "uppercase" : "none" }, style]}>
      {children}
    </Text2>
  );
}
