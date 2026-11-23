"use client";

/**
 * 知识库表单: 名称, 描述, 可见性. "新建" 和 "设置" 两个弹窗共用, 只是 action 和默认值不同.
 *
 * useActionState: 表单提交给 Server Action, Server Action 返回的状态 (字段错误, 成功) 回到这里显示.
 * 新建成功时 action 直接 redirect 到新知识库, 不会回到这里; 设置成功时返回 ok, 由 onSuccess 关弹窗.
 */

import { KB_DESCRIPTION_MAX, KB_NAME_MAX } from "@askfolio/core/kb-form";
import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { DialogActions } from "@/components/ui/dialog";
import { GlobeIcon, LockIcon } from "@/components/ui/icons";
import { Field, FormError, Input, Textarea } from "@/components/ui/input";
import { RadioCards } from "@/components/ui/radio-cards";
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
  const t = useT().kb.form;
  const visibilityOptions = [
    { value: "private", ...t.private, icon: <LockIcon /> },
    { value: "public", ...t.public, icon: <GlobeIcon /> },
  ];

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
      <RadioCards name="visibility" legend={t.visibility} options={visibilityOptions} defaultValue={defaults.visibility} />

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
