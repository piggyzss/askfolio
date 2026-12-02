/**
 * 偏好: 从「我的」点进来 (和「模型和用量」一样单独一页, 以后加新的设置也放得下).
 * 和网页设置页的 Preferences 同一套接口、同一套文案 (settings.*), 也分两段:
 *   Ask    回答长度 (说明跟着选中的变)                                ← PATCH /me/llm-settings
 *   Learn  题型 (四张卡片) + 每轮几道题 (5 / 10 / 15 / 20, 默认 10) + 追问 (开 / 关, 默认开)   ← PUT /me/learn-settings
 *   记忆   一张卡片「Folio 记得的事」→ app/memory.tsx (能看、能改、能删)
 * 每一段是一张白卡片 (ui/setting-card.tsx, 和「模型和用量」的模型参数同一种), 选项是撑满的 Segmented.
 * 每个人一份, 所有知识库通用; 点了先在界面上换过来再存, 存失败退回原来的并说一句. 从下一轮 / 下一次提问开始生效.
 */

import type { LlmSettings } from "@askfolio/core/api";
import type { TypePreference } from "@askfolio/core/learn";
import { useFeatures } from "@/features/app-config/app-config";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { getLearnerProfile, getLearnSettings, getLlmSettings, saveLearnSettings, setAnswerPreferences } from "@/api/client";
import { errorText } from "@/api/error-text";
import { useLoad } from "@/api/use-load";
import { QuestionTypeCards } from "@/features/learn/question-types";
import { AboutYouCard } from "@/features/about-you/card";
import { useT } from "@/i18n";
import { font, iconSize, pressedOpacity, space, typo, ui } from "@/theme";
import { listCard } from "@/ui/blocks";
import { LoadState } from "@/ui/load-state";
import { Appear } from "@/ui/motion";
import { RoundButton } from "@/ui/round-button";
import { Screen } from "@/ui/screen";
import { ANSWER_LENGTHS, ROUND_LENGTHS, type RoundLength } from "@askfolio/core/settings";
import { Segmented } from "@/ui/segmented";
import { SettingCard, SettingItem } from "@/ui/setting-card";
import { T } from "@/ui/text";

type Length = LlmSettings["answer"]["length"];
// 几组选项在 @askfolio/core/settings (和网页一样)
const LENGTHS: readonly Length[] = ANSWER_LENGTHS;

export default function Preferences() {
  const t = useT();
  // 追问开关第一版不放出来 (后端开关 features.follow_up_switch): 追问是「学扎实」的关键, 让人随手关掉反而学得不扎实
  const followUpSwitch = useFeatures().follow_up_switch;
  const s = t.settings;
  // 每次切回这一页都重新取 (网页上可能改过)
  const llmLoad = useLoad(getLlmSettings, [], { onFocus: true });
  const learnLoad = useLoad(getLearnSettings, [], { onFocus: true });
  // 关于你: 从修改页回来要看到新的, 所以也是每次切回来都取
  const aboutLoad = useLoad(getLearnerProfile, [], { onFocus: true });
  const llm = llmLoad.data ?? null;
  const learn = learnLoad.data ?? null;
  const [saving, setSaving] = useState<TypePreference | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function saveLength(length: Length) {
    if (!llm) return;
    setError(null);
    llmLoad.set({ ...llm, answer: { ...llm.answer, length } });
    try {
      llmLoad.set(await setAnswerPreferences({ ...llm.answer, length }));
    } catch (e) {
      llmLoad.set(llm);
      setError(errorText(e, t));
    }
  }

  async function saveLearn(change: { preference?: TypePreference; round_length?: RoundLength; follow_up?: boolean }) {
    if (!learn) return;
    setError(null);
    if (change.preference) setSaving(change.preference);
    learnLoad.set({ ...learn, ...change });
    try {
      learnLoad.set(await saveLearnSettings(change));
    } catch (e) {
      learnLoad.set(learn);
      setError(errorText(e, t));
    } finally {
      setSaving(null);
    }
  }

  const failed = llmLoad.failed || learnLoad.failed;
  return (
    <Screen>
      <RoundButton icon="chevron-left" label={t.ui.back} />
      <T variant="display" style={{ marginTop: space[4] }}>{s.tabs.preferences}</T>
      {(!llm || !learn) && (
        <LoadState
          failed={failed}
          onRetry={() => {
            void llmLoad.reload();
            void learnLoad.reload();
          }}
        />
      )}

      {aboutLoad.data && (
        <Appear>
          <T variant="section" style={{ marginTop: space[6] }}>{t.learnerProfile.section}</T>
          <T variant="small" style={{ marginTop: space[1], ...typo[13] }}>{t.learnerProfile.sectionHint}</T>
          <View style={{ marginTop: space[3] }}>
            <AboutYouCard profile={aboutLoad.data} />
          </View>
        </Appear>
      )}

      {llm && learn && (
        <>
          {/* Ask */}
          <T variant="section" style={{ marginTop: space[6] }}>{s.sections.answers.title}</T>
          <SettingCard style={{ marginTop: space[3] }}>
            <SettingItem first title={s.answerPrefs.lengthLabel} description={s.answerPrefs.lengths[llm.answer.length].hint}>
              <Segmented
                fill
                label={s.answerPrefs.lengthLabel}
                options={LENGTHS.map((v) => ({ key: v, label: s.answerPrefs.lengths[v].label }))}
                value={llm.answer.length}
                onChange={(v) => void saveLength(v)}
              />
            </SettingItem>
          </SettingCard>

          {/* Learn */}
          <T variant="section" style={{ marginTop: space[8] }}>{s.sections.learn.title}</T>
          <SettingCard style={{ marginTop: space[3] }}>
            <SettingItem first title={s.learnPrefs.questionTypes} description={s.learnPrefs.questionTypesHint}>
              <QuestionTypeCards value={learn.preference} saving={saving} onPick={(preference) => void saveLearn({ preference })} />
            </SettingItem>
            <SettingItem title={s.learnPrefs.roundLength} description={s.learnPrefs.roundLengthHint(learn.round_length)}>
              <Segmented
                fill
                label={s.learnPrefs.roundLength}
                options={ROUND_LENGTHS.map((n) => ({ key: String(n), label: String(n) }))}
                value={String(learn.round_length)}
                onChange={(v) => void saveLearn({ round_length: Number(v) as RoundLength })}
              />
            </SettingItem>
            {followUpSwitch && (
            <SettingItem title={s.learnPrefs.followUp} description={s.learnPrefs.followUpHint(learn.follow_up)}>
              <Segmented
                fill
                label={s.learnPrefs.followUp}
                options={[
                  { key: "on", label: s.learnPrefs.followUpOn },
                  { key: "off", label: s.learnPrefs.followUpOff },
                ]}
                value={learn.follow_up ? "on" : "off"}
                onChange={(v) => void saveLearn({ follow_up: v === "on" })}
              />
            </SettingItem>
            )}
          </SettingCard>

          {/* 记忆: 点进去看、改、删 */}
          <T variant="section" style={{ marginTop: space[8] }}>{s.memory.switchLabel}</T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.sections.memory.title}
            onPress={() => router.push("/memory")}
            style={({ pressed }) => ({ ...listCard, marginTop: space[3], padding: space[4], flexDirection: "row", alignItems: "center", gap: space[3], opacity: pressed ? pressedOpacity : 1 })}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="body" style={{ fontFamily: font.medium }}>{s.sections.memory.title}</T>
              <T variant="small" style={{ marginTop: space[0.5], ...typo[13] }}>{s.sections.memory.description}</T>
            </View>
            <Feather name="chevron-right" size={iconSize[16]} color={ui.off} />
          </Pressable>
        </>
      )}

      {error && <T variant="small" color={ui.danger} style={{ marginTop: space[4], textAlign: "center" }}>{error}</T>}
      <View style={{ height: space[8] }} />
    </Screen>
  );
}
