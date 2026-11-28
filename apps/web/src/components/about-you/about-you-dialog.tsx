"use client";

/**
 * 「先认识一下你」对话框 (网页和桌面 App): 身份 (贴纸卡 → 展开细分) + 主要用途 (可多选的胶囊). 一屏问完, 能跳过.
 *   mode="first"  首页: 还没回答过 (也没跳过) 时自动打开; 底部「跳过，以后再说」+「好了，开始」; 关掉 (Esc / 点背景) 也算跳过
 *   mode="edit"   设置页「关于你」的「修改」: 底部「取消」+「保存」
 * 保存由调用方传进来 (save: Server Action, 在 features/settings/actions.ts): components 不依赖具体功能.
 * 和手机端 app/about-you.tsx 同一套内容和规则.
 */

import { errorMessage, type LearnerProfile, type LearnerProfileUpdate } from "@askfolio/core/api";
import { detailFor, type LearnerDetail, type LearnerRole, type Purpose } from "@askfolio/core/learner-profile";
import { useState, useTransition } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";
import { DetailPills, PurposeChips, RoleCards } from "./parts";

export function AboutYouDialog({
  open,
  onClose,
  mode,
  initial,
  save,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  mode: "first" | "edit";
  initial?: LearnerProfile | null;
  save: (input: LearnerProfileUpdate) => Promise<ActionResult<LearnerProfile>>;
  onSaved?: (profile: LearnerProfile) => void;
}) {
  const t = useT();
  const c = t.learnerProfile;
  const [role, setRole] = useState<LearnerRole | null>(initial?.role ?? null);
  const [detail, setDetail] = useState<LearnerDetail | null>(initial?.detail ?? null);
  const [uses, setUses] = useState<Purpose[]>(initial?.uses ?? []);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(input: LearnerProfileUpdate) {
    setError(null);
    start(async () => {
      const result = await save(input);
      if (!result.ok) return setError(errorMessage(result.error, t));
      onSaved?.(result.data);
      onClose();
    });
  }

  return (
    <Dialog
      open={open}
      // 首次: 关掉也算跳过 (存一份空的, 以后不再弹); 修改: 关掉就是取消
      onClose={() => (mode === "first" && !pending ? submit({}) : onClose())}
      title={c.title}
      description={`${c.intro} ${c.changeLater}`}
    >
      <p className="mt-6 text-base font-medium text-ink">{c.roleLabel}</p>
      <div className="mt-4">
        <RoleCards
          value={role}
          onPick={(next) => {
            setRole(next);
            setDetail((d) => detailFor(next, d));
          }}
        />
      </div>
      {role && (
        <div key={role} className="mt-5 animate-tab-in">
          <p className="mb-2 text-sm text-graphite">{c.detailLabel[role]}</p>
          <DetailPills role={role} value={detail} onPick={setDetail} />
        </div>
      )}

      <p className="mt-6 mb-3 text-base font-medium text-ink">
        {c.usesLabel} <span className="text-sm font-normal text-graphite">{c.usesHint}</span>
      </p>
      <PurposeChips value={uses} onToggle={(p) => setUses((u) => (u.includes(p) ? u.filter((x) => x !== p) : [...u, p]))} multiple />

      <FormError className="mt-4">{error}</FormError>
      <div className="mt-7 flex items-center justify-end gap-2">
        {mode === "first" ? (
          <Button variant="ghost" disabled={pending} onClick={() => submit({})}>
            {c.skip}
          </Button>
        ) : (
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            {t.kb.form.cancel}
          </Button>
        )}
        <Button disabled={pending} onClick={() => submit({ role, detail, uses })}>
          {mode === "first" ? c.done : c.save}
        </Button>
      </div>
    </Dialog>
  );
}
