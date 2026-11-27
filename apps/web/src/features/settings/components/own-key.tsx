"use client";

/**
 * 设置页 "Your own model": 存着的 key, 先用谁的开关, 保存 / 更换 key 的表单.
 *
 * 表单的服务商是受控的 (选了服务商, 模型的建议和 "Get a key" 链接要跟着变);
 * 模型和 key 都在 FormData 里交给 Server Action.
 *
 * API key 输入框不用 type="password": 有密码框的表单会被浏览器当成登录表单 -
 * 模型输入框被当成 "用户名", 弹出保存的网站账号; 提交后还会问 "要保存密码吗", 把 API key 存进密码管理器.
 * 改成普通文本框, 用 CSS (-webkit-text-security) 把字符显示成圆点.
 * 保存按钮会让后端真的用这把 key 请求一次, 通过了才存 - 所以按钮叫 Save & verify.
 *
 * 提交用 onSubmit 而不是 <form action>: React 在 action 跑完后会自动重置表单,
 * 失败时用户选的服务商, 填的模型就都没了 (受控的下拉框还会和状态对不上).
 * 保存成功后整个表单按 updated_at 重新挂载, 清空 key 输入框.
 */

import { startTransition, useActionState, useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button, textLinkClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FormError, Input } from "@/components/ui/input";
import { RadioCards } from "@/components/ui/radio-cards";
import { Select } from "@/components/ui/select";
import type { ActionError } from "@/lib/action-result";
import type { LlmSettings } from "@/lib/api/client";
import { ErrorCode, errorMessage } from "@askfolio/core/api";
import type { Dictionary } from "@askfolio/core/locales";
import { removeCredentialAction, saveCredentialAction, setPreferOwnKeyAction } from "../actions";

// 先用谁: 选项的顺序; 文字在 settings.ownKey.preferences 里
const PREFERENCES = ["free", "own"] as const;

export function OwnKey({ settings }: { settings: LlmSettings }) {
  const { credential, providers } = settings;
  const [removing, setRemoving] = useState(false);
  const t = useT().settings.ownKey;
  // 服务商以后可能从列表里下架: 找不到名字就显示 id, 卡片照常显示 (不然连 Remove key 都点不到)
  const providerName = providers.find((p) => p.id === credential?.provider)?.name ?? credential?.provider;

  return (
    <div className="space-y-4">
      {credential && (
        <Card className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-base font-medium text-ink">{providerName}</p>
              <p className="mt-0.5 truncate font-mono text-xs text-graphite">
                {credential.model} · {t.keyEnding(credential.key_last4)}
              </p>
            </div>
            <Button variant="ghost-danger" size="sm" onClick={() => setRemoving(true)}>
              {t.removeKey}
            </Button>
          </div>
          <PreferenceForm preferOwnKey={settings.prefer_own_key} />
        </Card>
      )}

      <Card>
        <CredentialForm key={credential?.updated_at ?? "none"} settings={settings} />
      </Card>

      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        tone="danger"
        title={t.removeTitle}
        description={t.removeDescription}
        action={removeCredentialAction}
      />
    </div>
  );
}

function CredentialForm({ settings }: { settings: LlmSettings }) {
  const { credential, providers } = settings;
  const [state, formAction, pending] = useActionState(saveCredentialAction, null);
  const dict = useT();
  const t = dict.settings.ownKey;
  const [providerId, setProviderId] = useState(credential?.provider ?? providers[0].id);
  const provider = providers.find((p) => p.id === providerId) ?? providers[0];
  // 同一个服务商时 key 可以留空 (沿用已存的那把); 换了服务商必须填新的
  const keepsKey = credential?.provider === providerId;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="flex flex-col gap-5"
    >
      <p className="text-base font-medium text-ink">{credential ? t.changeTitle : t.addTitle}</p>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.provider} htmlFor="llm-provider">
          <Select
            id="llm-provider"
            name="provider"
            label={t.provider}
            value={providerId}
            onChange={setProviderId}
            options={providers.map((p) => ({ value: p.id, label: p.name }))}
          />
        </Field>
        {/* key: 换服务商时重新挂载, 模型重置成该服务商的默认建议 */}
        <ModelField key={providerId} suggestions={provider.models} initial={keepsKey ? credential.model : provider.models[0]} />
      </div>
      <Field
        label={t.apiKey}
        htmlFor="llm-key"
        hint={
          <>
            {t.keyHint}{" "}
            <a href={provider.key_url} target="_blank" rel="noreferrer" className={textLinkClasses}>
              {t.getKey}
            </a>
          </>
        }
      >
        <Input
          key={providerId}
          id="llm-key"
          name="api_key"
          autoComplete="off"
          spellCheck={false}
          data-1p-ignore
          data-lpignore="true"
          className="[-webkit-text-security:disc]"
          placeholder={keepsKey ? t.keepPlaceholder(credential.key_last4) : t.pastePlaceholder}
          required={!keepsKey}
        />
      </Field>

      <FormError>{state && !state.ok && credentialError(state.error, dict)}</FormError>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? t.verifying : t.save}
        </Button>
      </div>
    </form>
  );
}

// 模型: 可以手填任意名字, 下面一排是这个服务商的常用模型, 点一下填进去.
// 不用原生 <datalist>: 它的下拉样式改不了, 和服务商的下拉框长得不一样
function ModelField({ suggestions, initial }: { suggestions: readonly string[]; initial: string }) {
  const [model, setModel] = useState(initial);
  const t = useT().settings.ownKey;
  return (
    <Field label={t.model} htmlFor="llm-model">
      <Input
        id="llm-model"
        name="model"
        value={model}
        onChange={(e) => setModel(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        required
      />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {suggestions.map((m) => (
          <Chip key={m} selected={m === model} onClick={() => setModel(m)}>
            {m}
          </Chip>
        ))}
      </div>
    </Field>
  );
}

// 选中就提交: 不需要单独的保存按钮
function PreferenceForm({ preferOwnKey }: { preferOwnKey: boolean }) {
  const [state, formAction] = useActionState(setPreferOwnKeyAction, null);
  const dict = useT();
  const t = dict.settings.ownKey;
  return (
    <form action={formAction} onChange={(e) => e.currentTarget.requestSubmit()}>
      <RadioCards
        name="prefer"
        legend={t.preferenceLegend}
        options={PREFERENCES.map((value) => ({ value, ...t.preferences[value] }))}
        defaultValue={preferOwnKey ? "own" : "free"}
      />
      <FormError className="mt-3">{state && !state.ok && errorMessage(state.error, dict)}</FormError>
    </form>
  );
}

// 保存 key 失败的说法: 在设置页上就不说「去设置页检查」了, 直接说要检查什么
function credentialError(error: ActionError, dict: Dictionary): string {
  const t = dict.settings.ownKey;
  if (error.code === ErrorCode.USER_LLM_REJECTED) return t.keyRejected;
  if (error.code === ErrorCode.VALIDATION_FAILED && error.details?.field === "model") return t.modelRequired;
  return errorMessage(error, dict);
}
