/**
 * 知识库的表单 (名字, 描述), 新建 (app/new-library.tsx) 和设置 (app/edit-library.tsx) 共用.
 *   「私有 / 公开」在界面上收起来了 (知识库一律私有, 见 docs/product/design-log.md): 新建按私有, 改设置时原样带回
 *   文案和校验规则和网页共用 (kb.form, @askfolio/core/kb-form); 手机上一次只显示一句错误
 * 提交做什么由调用方给 (onSubmit: 新建 / 保存), 这里只管表单本身和「提交中 / 出错」.
 * 样子和删除确认一样是底部抽屉 (ui/sheet.tsx; 2026-11-25 统一: 以前是 iOS 系统的整页卡片式弹层, 背景和删除确认对不上):
 *   淡紫圆底的插画 → 居中的标题和一句说明 → 名字 / 描述两个输入框 → 用来做什么 (用途胶囊, 单选) → 黑色主按钮 → 灰字「取消」
 *   (主按钮和取消固定在抽屉底部 (Sheet 的 footer), 上面的内容比屏幕高时在中间滚)
 * 用来做什么: 新建时默认选「关于你」里的第一项用途 (取到之前先空着, 用户点过就不再改); 编辑时是这个知识库现在的.
 *   一个都不选 = 跟着「关于你」走 (以前建的知识库就是这样)
 *   键盘弹起时抽屉往上顶; 往下拖、点背景、点取消都能关. 关完 (抽屉滑下去以后) 才退回上一页 / 做完成后的跳转 (onDone)
 */

import type { Visibility } from "@askfolio/core/api";
import { validateKnowledgeBase } from "@askfolio/core/kb-form";
import { defaultPurpose, type Purpose } from "@askfolio/core/learner-profile";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { getLearnerProfile } from "@/api/client";
import { errorText } from "@/api/error-text";
import { PurposeChips } from "@/features/about-you/parts";
import { useT } from "@/i18n";
import { radius, space, typo, ui } from "@/theme";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { Reveal } from "@/ui/motion";
import { OnTile } from "@/ui/on-tile";
import { Sheet } from "@/ui/sheet";
import { Art, type ArtName } from "@/art/art";
import { tint } from "@/ui/blocks";
import { T } from "@/ui/text";

/** purpose: undefined 只出现在新建的初始值里 (表示「还不知道, 去取关于你的默认」); 交出去的是选中的或 null */
export type LibraryFields = { name: string; description: string; visibility: Visibility; purpose?: Purpose | null };

export function LibraryForm({
  title,
  intro,
  initial = { name: "", description: "", visibility: "private" },
  submit,
  pending,
  onSubmit,
  art = "newFolder",
  onDone,
}: {
  /** 头上淡紫圆底里的插画 */
  art?: ArtName;
  /** 提交成功、抽屉关完以后做什么 (默认退回上一页) */
  onDone?: () => void;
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
  const [purpose, setPurpose] = useState<Purpose | null>(initial.purpose ?? null);
  const touched = useRef(false);
  // 新建: 默认用「关于你」里的第一项用途 (取不到就空着)
  useEffect(() => {
    if (initial.purpose !== undefined) return;
    getLearnerProfile()
      .then((p) => {
        if (!touched.current) setPurpose(defaultPurpose(p));
      })
      .catch(() => null);
  }, [initial.purpose]);
  function pickPurpose(p: Purpose) {
    touched.current = true;
    setPurpose((now) => (now === p ? null : p));
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const done = useRef(false);

  async function send() {
    const invalid = validateKnowledgeBase({ name, description }, t.kb.validation);
    if (invalid.name || invalid.description) return setError(invalid.name ?? invalid.description ?? null);
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ name: name.trim(), description: description.trim(), visibility, purpose });
      done.current = true;
      setOpen(false);
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={() => !busy && setOpen(false)}
      keyboard
      onClosed={() => (done.current && onDone ? onDone() : router.back())}
      // 主按钮和「取消」固定在底部: 内容在上面滚 (小屏 + 用途胶囊排两行时, 整张表单比屏幕高)
      footer={
        <>
          <Button label={busy ? pending : submit} busy={busy} height={52} onPress={send} />
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => setOpen(false)} style={{ marginTop: space[1.5], paddingVertical: space[2] }}>
            <T variant="body" color={ui.graphite} style={{ textAlign: "center", ...typo[15] }}>{t.mobile.newLibrary.close}</T>
          </Pressable>
        </>
      }
    >
      <View style={{ alignItems: "center", marginTop: space[4], paddingHorizontal: space[1] }}>
        <View style={{ width: 92, height: 92, borderRadius: radius.pill, backgroundColor: tint("lilac", 0.3), alignItems: "center", justifyContent: "center" }}>
          <OnTile>
            <Art name={art} width={70} />
          </OnTile>
        </View>
        <T variant="section" style={{ marginTop: space[4], textAlign: "center" }}>{title}</T>
        {intro ? <T variant="small" style={{ marginTop: space[1.5], ...typo[15], textAlign: "center" }}>{intro}</T> : null}
      </View>

      <T variant="small" style={{ marginTop: space[5], marginBottom: space[2], color: ui.ink }}>{f.name}</T>
      <Field value={name} onChangeText={setName} placeholder={f.namePlaceholder} accessibilityLabel={f.name} autoFocus={!initial.name} />
      <T variant="small" style={{ marginTop: space[3], marginBottom: space[2], color: ui.ink }}>{f.description}</T>
      <Field value={description} onChangeText={setDescription} placeholder={f.descriptionPlaceholder} accessibilityLabel={f.description} multiline />
      <T variant="small" style={{ marginTop: space[4], color: ui.ink }}>{t.learnerProfile.purposeLabel}</T>
      <T variant="small" style={{ marginTop: space[1], marginBottom: space[2], ...typo[12] }}>{t.learnerProfile.purposeHint}</T>
      <PurposeChips value={purpose ? [purpose] : []} onToggle={pickPurpose} multiple={false} />
      <Reveal show={!!error}>
        <T variant="small" color={ui.danger} style={{ marginTop: space[3], textAlign: "center" }}>{error}</T>
      </Reveal>
    </Sheet>
  );
}
