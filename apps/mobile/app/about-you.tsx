/**
 * 关于你: 身份 (三张贴纸卡 → 展开细分) + 主要用途 (可多选的彩色胶囊). 一页问完, 能跳过.
 *   第一次: 登录并同意用 AI 之后, 还没回答过就自动打开 (features/about-you/bridge.tsx). 底部「好了，开始」+「跳过，以后再说」;
 *           跳过也存一份空的 (以后不再问)
 *   ?edit=1: 从偏好页「关于你」进来改. 左上角返回, 底部「保存」
 * 选的东西放进问答、出题、学习报告的系统提示词 (后端 learner_profile 模块), 只当倾向, 不当规则.
 * 样子是作者在设计稿里挑的 (2026-11-28: 一页问完 A + 贴纸卡 R3 + 胶囊 P1), 见 docs/ideas/learn/learner-profile.md.
 */

import type { LearnerProfileUpdate } from "@askfolio/core/api";
import { detailFor, type LearnerDetail, type LearnerRole, type Purpose } from "@askfolio/core/learner-profile";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getLearnerProfile, saveLearnerProfile } from "@/api/client";
import { errorText } from "@/api/error-text";
import { markLearnerProfileAnswered } from "@/features/about-you/bridge";
import { DetailPills, PurposeChips, RoleCards } from "@/features/about-you/parts";
import { useT } from "@/i18n";
import { column, space, typo, ui } from "@/theme";
import { Button } from "@/ui/button";
import { Layout, Reveal, Swap } from "@/ui/motion";
import { RoundButton } from "@/ui/round-button";
import { T } from "@/ui/text";

export default function AboutYou() {
  const t = useT();
  const c = t.learnerProfile;
  const insets = useSafeAreaInsets();
  const editing = useLocalSearchParams<{ edit?: string }>().edit === "1";
  const [role, setRole] = useState<LearnerRole | null>(null);
  const [detail, setDetail] = useState<LearnerDetail | null>(null);
  const [uses, setUses] = useState<Purpose[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 修改时先填上现在选的 (取不到就从空的开始, 照样能改)
  useEffect(() => {
    if (!editing) return;
    getLearnerProfile()
      .then((p) => {
        setRole(p.role ?? null);
        setDetail(p.detail ?? null);
        setUses(p.uses ?? []);
      })
      .catch(() => null);
  }, [editing]);

  function pickRole(next: LearnerRole) {
    setRole(next);
    setDetail((d) => detailFor(next, d));
  }

  function toggleUse(p: Purpose) {
    setUses((u) => (u.includes(p) ? u.filter((x) => x !== p) : [...u, p]));
  }

  async function save(body: LearnerProfileUpdate) {
    setBusy(true);
    setError(null);
    try {
      await saveLearnerProfile(body);
      markLearnerProfileAnswered();
      if (router.canGoBack()) router.back();
      else router.replace("/");
    } catch (e) {
      setError(errorText(e, t));
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: ui.paper }}>
      <ScrollView contentContainerStyle={{ ...column, paddingTop: insets.top + space[3], paddingHorizontal: space[5], paddingBottom: space[6] }}>
        {editing ? <RoundButton icon="chevron-left" label={t.ui.back} /> : null}
        <T variant="display" style={{ marginTop: editing ? space[4] : space[6], ...typo[30] }}>{c.title}</T>
        <T variant="small" style={{ marginTop: space[1], ...typo[15] }}>{c.intro}</T>

        <T variant="heading" style={{ marginTop: space[8] }}>{c.roleLabel}</T>
        <View style={{ marginTop: space[4] }}>
          <RoleCards value={role} onPick={pickRole} />
        </View>
        <Layout>
          <Reveal show={role !== null}>
            {role ? (
              <Swap id={role} style={{ marginTop: space[4] }}>
                <T variant="small" style={{ ...typo[13], marginBottom: space[2] }}>{c.detailLabel[role]}</T>
                <DetailPills role={role} value={detail} onPick={setDetail} />
              </Swap>
            ) : null}
          </Reveal>

          <T variant="heading" style={{ marginTop: space[8] }}>
            {c.usesLabel}
            <T variant="small" style={{ ...typo[13] }}>{`  ${c.usesHint}`}</T>
          </T>
          <View style={{ marginTop: space[3] }}>
            <PurposeChips value={uses} onToggle={toggleUse} multiple />
          </View>
        </Layout>
        <Reveal show={!!error}>
          <T variant="small" color={ui.danger} style={{ marginTop: space[4], textAlign: "center" }}>{error}</T>
        </Reveal>
      </ScrollView>

      <View style={{ ...column, paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: insets.bottom + space[3] }}>
        <Button label={editing ? c.save : c.done} busy={busy} disabled={busy} height={54} onPress={() => save({ role, detail, uses })} />
        {editing ? null : <Button variant="plain" label={c.skip} disabled={busy} onPress={() => save({})} />}
      </View>
    </View>
  );
}
