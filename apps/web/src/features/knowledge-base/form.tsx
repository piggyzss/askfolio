"use client";

/**
 * 知识库表单：名称、描述、可见性。「新建」和「设置」两个弹窗共用，只是 action 和默认值不同。
 *
 * useActionState：表单提交给 Server Action，Server Action 返回的状态（字段错误、成功）回到这里显示。
 * 新建成功时 action 直接 redirect 到新知识库，不会回到这里；设置成功时返回 ok，由 onSuccess 关弹窗。
 */

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { DialogActions } from "@/components/ui/dialog";
import { GlobeIcon, LockIcon } from "@/components/ui/icons";
import { Field, Input, Textarea } from "@/components/ui/input";
import { RadioCards } from "@/components/ui/radio-cards";
import type { KnowledgeBaseFormState, KnowledgeBaseFormValues } from "./form-schema";

const VISIBILITY_OPTIONS = [
  {
    value: "private",
    label: "Private",
    description: "Only you can see this knowledge base and its documents.",
    icon: <LockIcon />,
  },
  {
    value: "public",
    label: "Public",
    description: "Anyone signed in can find it and read its documents. Only you can edit.",
    icon: <GlobeIcon />,
  },
];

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

  useEffect(() => {
    if (state.ok) onSuccess?.();
  }, [state, onSuccess]);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label="Name" htmlFor="kb-name" error={state.fieldErrors?.name}>
        <Input
          id="kb-name"
          name="name"
          defaultValue={defaults.name}
          placeholder="e.g. Product handbook"
          maxLength={80}
          autoComplete="off"
          data-autofocus
          aria-invalid={Boolean(state.fieldErrors?.name)}
        />
      </Field>
      <Field label="Description" htmlFor="kb-description" optional error={state.fieldErrors?.description}>
        <Textarea
          id="kb-description"
          name="description"
          defaultValue={defaults.description}
          placeholder="What's in here?"
          maxLength={500}
          rows={3}
          aria-invalid={Boolean(state.fieldErrors?.description)}
        />
      </Field>
      <RadioCards name="visibility" legend="Visibility" options={VISIBILITY_OPTIONS} defaultValue={defaults.visibility} />

      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <DialogActions>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <SubmitButton label={submitLabel} pendingLabel={pendingLabel} />
      </DialogActions>
    </form>
  );
}
