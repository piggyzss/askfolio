/**
 * 新建知识库: 从书架 (或者还没有知识库时的学习 / 提问页) 滑上来.
 *   名字, 描述, 谁能看见 (私有 / 公开 两张卡片, 选中的淡紫底 + 紫色细边). 这里不传文件
 *   (新建时只填信息, 建好以后知识库页有上传方块).
 * 文案和校验规则和网页的新建弹窗共用 (kb.form / kb.create).
 * 建好了: 跳到知识库标签并选中这个新知识库 (书架记住的那个), 那里有三步进度和上传方块.
 */

import { validateKnowledgeBase } from "@askfolio/core/kb-form";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { createKnowledgeBase } from "@/api/client";
import { errorText } from "@/api/error-text";
import { setCurrentLibrary } from "@/features/libraries/current";
import { reloadLibraries } from "@/features/libraries/store";
import { useT } from "@/i18n";
import { font, radius, ui } from "@/theme";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { selectable } from "@/ui/blocks";
import { T } from "@/ui/text";
import { Screen } from "@/ui/screen";
import { RoundButton } from "@/ui/round-button";

type Visibility = "private" | "public";

export default function NewLibrary() {
  const t = useT();
  const f = t.kb.form;
  const v = t.kb.validation;
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const trimmed = name.trim();
    // 和网页同一套校验 (@askfolio/core/kb-form); 手机上一次只显示一句
    const invalid = validateKnowledgeBase({ name, description }, v);
    if (invalid.name || invalid.description) return setError(invalid.name ?? invalid.description ?? null);
    setBusy(true);
    setError(null);
    try {
      const kb = await createKnowledgeBase({ name: trimmed, description: description.trim(), visibility });
      setCurrentLibrary(kb.id);
      reloadLibraries(); // 学习、提问、书架都看到新的知识库
      router.back();
      router.navigate("/library");
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  return (
      <Screen keyboard>
        <RoundButton icon="chevron-down" label={t.mobile.newLibrary.close} />
        <T variant="display" style={{ marginTop: 24 }}>{t.kb.create.title}</T>
        <T variant="small" style={{ marginTop: 8, fontSize: 14, lineHeight: 20 }}>{t.kb.create.description}</T>

        <T variant="small" style={{ marginTop: 28, marginBottom: 8, color: ui.ink }}>{f.name}</T>
        <Field value={name} onChangeText={setName} placeholder={f.namePlaceholder} accessibilityLabel={f.name} autoFocus />
        <T variant="small" style={{ marginTop: 16, marginBottom: 8, color: ui.ink }}>{f.description}</T>
        <Field value={description} onChangeText={setDescription} placeholder={f.descriptionPlaceholder} accessibilityLabel={f.description} />
        <T variant="small" style={{ marginTop: 16, marginBottom: 8, color: ui.ink }}>{f.visibility}</T>
        <View style={{ flexDirection: "row", gap: 12 }}>
          {(["private", "public"] as const).map((option) => {
            const on = visibility === option;
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => setVisibility(option)}
                style={{ flex: 1, padding: 14, borderRadius: radius.lg, ...selectable(on) }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Feather name={option === "private" ? "lock" : "globe"} size={14} color={ui.ink} />
                  <T variant="body" style={{ fontFamily: font.medium }}>{f[option].label}</T>
                </View>
                <T variant="small" numberOfLines={3} style={{ marginTop: 4, fontSize: 12 }}>{f[option].description}</T>
              </Pressable>
            );
          })}
        </View>
        {error && <T variant="small" color={ui.danger} style={{ marginTop: 12 }}>{error}</T>}
        <View style={{ marginTop: 24 }}>
          <Button label={busy ? t.kb.create.pending : t.kb.create.submit} busy={busy} height={52} onPress={submit} />
        </View>
      </Screen>
  );
}
