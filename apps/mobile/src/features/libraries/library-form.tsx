/**
 * 知识库的表单 (名字, 描述), 新建 (app/new-library.tsx) 和设置 (app/edit-library.tsx) 共用.
 *   「私有 / 公开」在界面上收起来了 (知识库一律私有, 见 docs/product/design-log.md): 新建按私有, 改设置时原样带回
 *   文案和校验规则和网页共用 (kb.form, @askfolio/core/kb-form); 手机上一次只显示一句错误
 * 提交做什么由调用方给 (onSubmit: 新建 / 保存), 这里只管表单本身和「提交中 / 出错」.
 */

import type { Visibility } from "@askfolio/core/api";
import { validateKnowledgeBase } from "@askfolio/core/kb-form";
import { useState } from "react";
import { View } from "react-native";
import { errorText } from "@/api/error-text";
import { useT } from "@/i18n";
import { ui } from "@/theme";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { RoundButton } from "@/ui/round-button";
import { Screen } from "@/ui/screen";
import { T } from "@/ui/text";

export type LibraryFields = { name: string; description: string; visibility: Visibility };

export function LibraryForm({
  title,
  intro,
  initial = { name: "", description: "", visibility: "private" },
  submit,
  pending,
  onSubmit,
}: {
  title: string;
  intro?: string;
  initial?: LibraryFields;
  submit: string;
  pending: string;
  onSubmit: (fields: LibraryFields) => Promise<void>;
}) {
  const t = useT();
  const f = t.kb.form;
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const visibility = initial.visibility;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    const invalid = validateKnowledgeBase({ name, description }, t.kb.validation);
    if (invalid.name || invalid.description) return setError(invalid.name ?? invalid.description ?? null);
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ name: name.trim(), description: description.trim(), visibility });
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen keyboard>
      <RoundButton icon="chevron-down" label={t.mobile.newLibrary.close} />
      <T variant="display" style={{ marginTop: 24 }}>{title}</T>
      {intro ? <T variant="small" style={{ marginTop: 8, fontSize: 14, lineHeight: 20 }}>{intro}</T> : null}

      <T variant="small" style={{ marginTop: 28, marginBottom: 8, color: ui.ink }}>{f.name}</T>
      <Field value={name} onChangeText={setName} placeholder={f.namePlaceholder} accessibilityLabel={f.name} autoFocus={!initial.name} />
      <T variant="small" style={{ marginTop: 16, marginBottom: 8, color: ui.ink }}>{f.description}</T>
      <Field value={description} onChangeText={setDescription} placeholder={f.descriptionPlaceholder} accessibilityLabel={f.description} />
      {error && <T variant="small" color={ui.danger} style={{ marginTop: 12 }}>{error}</T>}
      <View style={{ marginTop: 24 }}>
        <Button label={busy ? pending : submit} busy={busy} height={52} onPress={send} />
      </View>
    </Screen>
  );
}
