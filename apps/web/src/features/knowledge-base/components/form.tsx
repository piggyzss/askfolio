"use client";

/**
 * 知识库表单: 名称, 描述, 用来做什么. "新建" 和 "设置" 两个弹窗共用, 只是 action 和默认值不同.
 * 用来做什么 (用途胶囊, 单选, 和手机端同一套): 新建时默认选「关于你」里的第一项 (打开后去取, 用户点过就不再改);
 *   设置里是这个知识库现在的; 一个都不选 = 跟着「关于你」走. 选中的通过隐藏的 purpose 字段交给 Server Action.
 * 「私有 / 公开」在界面上收起来了 (知识库一律私有, 见 docs/product/design-log.md); 后端的字段和权限还在.
 *
 * useActionState: 表单提交给 Server Action, Server Action 返回的状态 (字段错误, 成功) 回到这里显示.
 * 新建成功时 action 直接 redirect 到新知识库, 不会回到这里; 设置成功时返回 ok, 由 onSuccess 关弹窗.
 */

import { KB_DESCRIPTION_MAX, KB_NAME_MAX } from "@askfolio/core/kb-form";
import type { Purpose } from "@askfolio/core/learner-profile";
import { useActionState, useEffect, useRef, useState } from "react";
import { PurposeChips } from "@/components/about-you/parts";
import { useFormStatus } from "react-dom";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { DialogActions } from "@/components/ui/dialog";
import { Field, FormError, Input, Textarea } from "@/components/ui/input";
import { defaultPurposeAction } from "../actions";
import type { KnowledgeBaseFormState, KnowledgeBaseFormValues } from "../utils/form-schema";

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? pendingLabel : label}
    </Button>
  );
}

export function KnowledgeBaseForm({
  action,
  defaults = { name: "", description: "", visibility: "private" },
  submitLabel,
  pendingLabel,
  onCancel,
  onSuccess,
}: {
  action: (prev: KnowledgeBaseFormState, formData: FormData) => Promise<KnowledgeBaseFormState>;
  defaults?: KnowledgeBaseFormValues;
  submitLabel: string;
  pendingLabel: string;
  onCancel: () => void;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState(action, {});
  const dict = useT();
  const t = dict.kb.form;
  const p = dict.learnerProfile;
  const [purpose, setPurpose] = useState<Purpose | null>(defaults.purpose ?? null);
  const touched = useRef(false);
  // 新建: 默认用「关于你」里的第一项用途
  useEffect(() => {
    if (defaults.purpose !== undefined) return;
    let live = true;
    void defaultPurposeAction().then((d) => {
      if (live && !touched.current) setPurpose(d);
    });
    return () => {
      live = false;
    };
  }, [defaults.purpose]);
  useEffect(() => {
    if (state.ok) onSuccess?.();
  }, [state, onSuccess]);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label={t.name} htmlFor="kb-name" error={state.fieldErrors?.name}>
        <Input
          id="kb-name"
          name="name"
          defaultValue={defaults.name}
          placeholder={t.namePlaceholder}
          maxLength={KB_NAME_MAX}
          autoComplete="off"
          data-autofocus
          aria-invalid={Boolean(state.fieldErrors?.name)}
        />
      </Field>
      <Field label={t.description} htmlFor="kb-description" optional error={state.fieldErrors?.description}>
        <Textarea
          id="kb-description"
          name="description"
          defaultValue={defaults.description}
          placeholder={t.descriptionPlaceholder}
          maxLength={KB_DESCRIPTION_MAX}
          rows={3}
          aria-invalid={Boolean(state.fieldErrors?.description)}
        />
      </Field>

      <div>
        <p className="text-sm font-medium text-ink">{p.purposeLabel}</p>
        <p className="mt-0.5 mb-2.5 text-xs text-graphite">{p.purposeHint}</p>
        <PurposeChips
          value={purpose ? [purpose] : []}
          onToggle={(next) => {
            touched.current = true;
            setPurpose((now) => (now === next ? null : next));
          }}
          multiple={false}
        />
        <input type="hidden" name="purpose" value={purpose ?? ""} />
      </div>

      <FormError>{state.error}</FormError>
      <DialogActions>
        <Button type="button" variant="secondary" onClick={onCancel}>
          {t.cancel}
        </Button>
        <SubmitButton label={submitLabel} pendingLabel={pendingLabel} />
      </DialogActions>
    </form>
  );
}
