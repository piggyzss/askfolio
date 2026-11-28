/**
 * 三种题型 (和网页 features/learn/components 的 choice-step / explain-step / card-step 同一套流程):
 *   选择题       选一个 → 检查 → 后端判 → 对 / 不对 + 讲解 + 原文 → 下一题 (正确答案交了才知道)
 *   用自己的话讲 写一段 (或者点麦克风说, 见 ui/mic.tsx) → 后端批改: 讲全了 → 讲解; 漏了要点 → Folio 的气泡里写
 *                讲到了什么, 漏了什么 + 追问一次 → 讲解 (批改是对话: 你的回答 + Folio 点评)
 *   闪卡         点卡片翻面 (背面随题给) → 自己说记得怎么样 → 下一张 (没有批改要看)
 * 每交一次, 后端返回这一轮的新状态: feedback 是刚交的这道题的批改, question 是下一题.
 * 先显示批改, 用户点「下一题」才换.
 */

import type { LearnFollowUp, LearnQuestion, LearnRound } from "@askfolio/core/api";
import { Feather } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Art, folio } from "@/art/art";
import { useT } from "@/i18n";
import { alpha, alphas, border, font, iconSize, radius, shadow, space, typo, ui } from "@/theme";
import { Mine, ResultMark, Say, selectable, tint } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { MicButton, speechAvailable } from "@/ui/mic";
import { Appear, Swap } from "@/ui/motion";
import { T } from "@/ui/text";
import { CitedText, Explanation, Footer, PromptText, QuestionCard, SlowHint, SourceQuote } from "./parts";
import { OnTile, onTile } from "@/ui/on-tile";

/** 交一次答案: 返回这一轮的新状态; 出错返回 null (错误由做题页显示) */
export type Send = (answer: string, followUp?: boolean) => Promise<LearnRound | null>;

type StepProps = { eyebrow: string; question: LearnQuestion; last: boolean; send: Send; advance: (next: LearnRound) => void };

const INPUT = {
  minHeight: 110,
  padding: space[3],
  borderRadius: radius.md,
  borderWidth: border.hair,
  borderColor: ui.lineStrong,
  backgroundColor: ui.card,
  ...typo[15],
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
      <View accessibilityRole="radiogroup" style={{ marginTop: space[4], gap: space[2] }}>
        {(question.choices ?? []).map((c, i) => {
          const isAnswer = i === answer;
          const isPicked = i === picked;
          const checked = Boolean(feedback);
          // 没判: 统一的选中样式 (selectable); 判过之后: 正确答案薄荷绿底 + 绿边, 其余白底浅灰边
          const look = checked ? { backgroundColor: isAnswer ? tint("mint", 0.25) : ui.card, borderWidth: border.strong, borderColor: isAnswer ? ui.ok : ui.line } : selectable(isPicked);
          return (
            <Pressable
              key={i}
              accessibilityRole="radio"
              accessibilityState={{ selected: isPicked, disabled: checked }}
              disabled={checked || busy}
              onPress={() => setPicked(i)}
              style={{ flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[3], paddingHorizontal: space[3], borderRadius: radius.md, ...look }}
            >
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: radius.pill,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: checked && isAnswer ? ui.ok : !checked && isPicked ? ui.brand : ui.paper,
                  borderWidth: (checked && isAnswer) || (!checked && isPicked) ? 0 : 1,
                  borderColor: ui.line,
                }}
              >
                {checked && isAnswer ? (
                  <Feather name="check" size={iconSize[14]} color={ui.onFill} />
                ) : (
                  <T variant="small" color={!checked && isPicked ? ui.onFill : ui.graphite}>{String.fromCharCode(65 + i)}</T>
                )}
              </View>
              {/* 判完后的正确答案是薄荷色的块 (两种模式一样的浅色), 字用浅色模式的墨色 */}
              {/* flex: 1 占满字母圈之外的宽度, 长选项才会换行而不是顶出卡片 */}
              <View style={{ flex: 1, minWidth: 0 }}>
                <CitedText text={c} color={checked && !isAnswer ? ui.soft : checked && isAnswer ? onTile.ink : ui.ink} />
              </View>
            </Pressable>
          );
        })}
      </View>
      {feedback && result ? (
        <Appear>
          <Explanation
            right={feedback.right}
            lead={feedback.right ? t.choice.right : t.choice.wrong}
            feedback={feedback}
            last={last}
            onNext={() => advance(result)}
            answer={picked !== null ? `${String.fromCharCode(65 + picked)} · ${(question.choices ?? [])[picked]}` : undefined}
          />
        </Appear>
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
          <View style={{ marginTop: space[4] }}>
            <AnswerInput value={answer} onChange={setAnswer} busy={busy} placeholder={t.placeholder} label={t.answerLabel} prompt={question.prompt} polish={polish} />
          </View>
          <Footer>
            <Button variant="plain" label={t.notSure} height={40} disabled={busy} onPress={() => submit("", false, true)} />
            <Button label={t.submit} height={44} busy={busy} disabled={!answer.trim() || busy} onPress={() => submit(answer, false)} />
          </Footer>
          <SlowHint active={busy} />
        </>
      ) : (
        <Appear style={{ marginTop: space[5], gap: space[4] }}>
          {feedback && result ? (
            <Swap id="result">
              <Explanation
                right={feedback.right}
                lead={feedback.right ? t.gotIt : t.missingPiece}
                feedback={feedback}
                last={last}
                onNext={() => advance(result)}
                answer={feedback.answer || undefined}
              />
            </Swap>
          ) : followUp ? (
            <Swap id={`follow-${followUp.question}`} style={{ gap: space[4] }}>
              {answer.trim() ? <Mine>{answer}</Mine> : null}
              <Say on="card">
                {covered ? (
                  <View style={{ flexDirection: "row", gap: space[2] }}>
                    <ResultMark right />
                    <View style={{ flex: 1 }}>
                      <T variant="small" color={ui.graphite}>{t.covered}</T>
                      <CitedText text={covered} size={13} />
                    </View>
                  </View>
                ) : null}
                {missing ? (
                  <View style={{ flexDirection: "row", gap: space[2], marginTop: covered ? space[2] : 0 }}>
                    <ResultMark right={false} />
                    <View style={{ flex: 1 }}>
                      <T variant="small" color={ui.graphite}>{t.missing}</T>
                      <CitedText text={missing} size={13} />
                    </View>
                  </View>
                ) : null}
                {/* 追问: 气泡里一块淡紫 (和网页的 Follow-up 一样) */}
                <View style={{ marginTop: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: ui.brandWash }}>
                  <T variant="eyebrow" color={ui.brand}>{t.followUp}</T>
                  <View style={{ marginTop: space[1] }}>
                    <CitedText text={followUp.question} size={13} />
                  </View>
                </View>
              </Say>
              <AnswerInput value={reply} onChange={setReply} busy={busy} placeholder={t.followUpPlaceholder} label={t.followUpLabel} prompt={followUp.question} polish={polish} minHeight={80} />
              <Footer>
                <Button variant="plain" label={t.skipFollowUp} height={40} disabled={busy} onPress={() => submit("", true)} />
                <Button label={t.answer} height={48} busy={busy} disabled={!reply.trim() || busy} onPress={() => submit(reply, true)} />
              </Footer>
              <SlowHint active={busy} />
            </Swap>
          ) : null}
        </Appear>
      )}
    </>
  );
}

// 自评的三个按钮: 记不得 / 差一点 / 记得 (Folio 的三种表情)
const RATINGS = [
  { mood: "sad", knew: false, color: "sky" }, // 不用粉色底的方块 (样式规范 12.5)
  { mood: "happy", knew: false, color: "butter" },
  { mood: "wow", knew: true, color: "mint" },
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
        <Swap id={flipped ? "back" : "front"}>
        {flipped ? (
          // 背面: 白卡, 后面垫两张往两边斜着散开的彩色卡 (和网页闪卡一样)
          <View style={{ marginTop: space[6] }}>
            <View style={{ position: "absolute", inset: 0, borderRadius: radius.xl, backgroundColor: tint("lilac", 0.45), transform: [{ rotate: "-6deg" }, { scale: 0.96 }] }} />
            <View style={{ position: "absolute", inset: 0, borderRadius: radius.xl, backgroundColor: tint("sky", 0.55), transform: [{ rotate: "4deg" }, { scale: 0.96 }] }} />
            <View style={{ minHeight: 220, borderRadius: radius.xl, backgroundColor: ui.card, padding: space[5], boxShadow: shadow.lifted }}>
              <T variant="eyebrow" color={ui.graphite}>{t.answer}</T>
              <View style={{ marginTop: space[3] }}>
                <CitedText text={question.back ?? ""} size={18} />
              </View>
              <View style={{ marginTop: "auto", paddingTop: space[3] }}>
                <T variant="small" color={ui.soft}>{t.seeQuestion}</T>
              </View>
            </View>
          </View>
        ) : (
          <QuestionCard eyebrow={eyebrow} minHeight={220}>
            <PromptText>{question.prompt}</PromptText>
            <View style={{ marginTop: space[4], flexDirection: "row", alignItems: "center", gap: space[1.5] }}>
              <Feather name="rotate-cw" size={iconSize[14]} color={alpha(ui.onFill, alphas[75])} />
              <T variant="small" color={alpha(ui.onFill, alphas[75])}>{t.tapToSee}</T>
            </View>
          </QuestionCard>
        )}
        </Swap>
      </Pressable>

      {flipped ? (
        <Appear delay={80} style={{ marginTop: space[4] }}>
          <View style={{ gap: space[2] }}>
            {question.sources.map((s, i) => (
              <SourceQuote key={s.name + i} index={i + 1} source={s} />
            ))}
          </View>
          <T variant="small" color={ui.graphite} style={{ marginTop: space[4], textAlign: "center" }}>{t.howWell}</T>
          <View style={{ marginTop: space[2], flexDirection: "row", gap: space[2] }}>
            {RATINGS.map((r) => (
              <Pressable
                key={r.mood}
                accessibilityRole="button"
                disabled={busy}
                onPress={() => rate(r.knew)}
                style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: space[1.5], paddingVertical: space[3], borderRadius: radius.lg, backgroundColor: tint(r.color, 0.4), opacity: busy ? 0.5 : pressed ? 0.7 : 1 })}
              >
                <OnTile>
                  <Art name={folio("lilac", r.mood)} width={30} />
                  <T variant="small" color={onTile.ink}>{t.ratings[r.mood]}</T>
                </OnTile>
              </Pressable>
            ))}
          </View>
        </Appear>
      ) : (
        <Footer>
          <Button variant="plain" label={t.skip} height={40} disabled={busy} onPress={() => rate(false)} />
          <T variant="small" color={ui.soft} style={{ flex: 1, textAlign: "right" }}>{t.thinkFirst}</T>
        </Footer>
      )}
    </>
  );
}

/** 作答的输入框 + 右下角的麦克风 (语音作答: 系统识别, 字填进输入框, 能改了再交). 用自己的话讲和回答追问共用 */
function AnswerInput({
  value,
  onChange,
  busy,
  placeholder,
  label,
  prompt,
  polish,
  minHeight,
}: {
  value: string;
  onChange: (text: string) => void;
  busy: boolean;
  placeholder: string;
  label: string;
  prompt: string;
  polish?: (text: string) => Promise<string>;
  minHeight?: number;
}) {
  const t = useT().learn.explain;
  return (
    <View>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline
        placeholder={placeholder}
        placeholderTextColor={ui.soft}
        accessibilityLabel={label}
        editable={!busy}
        style={[INPUT, minHeight ? { minHeight } : null, speechAvailable && { paddingBottom: 52 }]}
      />
      <View style={{ position: "absolute", right: 10, bottom: 10 }}>
        <MicButton value={value} onChange={onChange} disabled={busy} label={t.speak} prompt={prompt} polish={polish} />
      </View>
    </View>
  );
}
