/**
 * 新建知识库: 从知识库页 (或者还没有知识库时的学习 / 提问页) 滑上来. 名字, 描述, 谁能看见 (私有 / 公开).
 * 文案和校验规则和网页的新建弹窗共用 (kb.form / kb.create). 建好就回去, 列表会在回到那一页时重新取.
 */

import { errorMessage, isApiError } from "@askfolio/core/api";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createKnowledgeBase } from "@/api/client";
import { useT } from "@/i18n";
import { font, ui } from "@/theme";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { IndexCard } from "@/ui/paper";
import { T } from "@/ui/text";

type Visibility = "private" | "public";

export default function NewLibrary() {
  const t = useT();
  const f = t.kb.form;
  const v = t.kb.validation;
  const insets = useSafeAreaInsets();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const trimmed = name.trim();
    if (!trimmed) return setError(v.nameRequired);
    if (trimmed.length > 80) return setError(v.nameTooLong);
    if (description.length > 500) return setError(v.descriptionTooLong);
    setBusy(true);
    setError(null);
    try {
      await createKnowledgeBase({ name: trimmed, description: description.trim(), visibility });
      router.back();
    } catch (e) {
      setError(isApiError(e) ? errorMessage(e, t) : t.auth.errors.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ui.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 22, paddingBottom: insets.bottom + 24 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.mobile.newLibrary.close}
          onPress={() => router.back()}
          style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line }}
        >
          <Feather name="chevron-down" size={22} color={ui.ink} />
        </Pressable>
        <T variant="display" style={{ marginTop: 24, fontSize: 30, lineHeight: 34 }}>{t.kb.create.title}</T>
        <T variant="small" style={{ marginTop: 8, fontSize: 14, lineHeight: 20 }}>{t.kb.create.description}</T>

        <IndexCard style={{ marginTop: 28 }}>
          <T variant="eyebrow">{f.name}</T>
          <View style={{ marginTop: 8 }}>
            <Field value={name} onChangeText={setName} placeholder={f.namePlaceholder} accessibilityLabel={f.name} autoFocus />
          </View>
          <T variant="eyebrow" style={{ marginTop: 18 }}>{f.description}</T>
          <View style={{ marginTop: 8 }}>
            <Field value={description} onChangeText={setDescription} placeholder={f.descriptionPlaceholder} accessibilityLabel={f.description} />
          </View>
          <T variant="eyebrow" style={{ marginTop: 18 }}>{f.visibility}</T>
          <View style={{ marginTop: 8, gap: 8 }}>
            {(["private", "public"] as const).map((option) => {
              const on = visibility === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setVisibility(option)}
                  style={{ flexDirection: "row", gap: 12, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: on ? ui.ink : ui.line, backgroundColor: on ? ui.card : ui.paper }}
                >
                  <View style={{ marginTop: 2, width: 18, height: 18, borderRadius: 9, borderWidth: on ? 5.5 : 1.5, borderColor: on ? ui.ink : ui.off }} />
                  <View style={{ flex: 1 }}>
                    <T variant="body" style={{ fontFamily: font.medium }}>{f[option].label}</T>
                    <T variant="small" style={{ marginTop: 2 }}>{f[option].description}</T>
                  </View>
                </Pressable>
              );
            })}
          </View>
          {error && <T variant="small" color={ui.danger} style={{ marginTop: 12 }}>{error}</T>}
          <View style={{ marginTop: 18 }}>
            <Button label={busy ? t.kb.create.pending : t.kb.create.submit} busy={busy} onPress={submit} />
          </View>
        </IndexCard>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
