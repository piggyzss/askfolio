"use client";

/**
 * 确认弹窗. 每个确认弹窗只需要给 title 和 description, 按钮是固定的两套:
 *   tone="confirm"  Confirm - 普通的 "确定要这样做吗"
 *   tone="danger"   Delete  - 删除等不可撤销的操作
 * 不允许各处自定义按钮文案和颜色: 同一类操作长得一样, 用户扫一眼就知道后果.
 * 描述里被操作的对象 (知识库名, 文件名) 用 ConfirmSubject 包起来.
 *
 * action 是一个 Server Action (已经 bind 好参数). 成功后关闭弹窗;
 * action 里 redirect 了 (比如删完知识库回首页) 就直接跳走.
 * 返回失败的 ActionResult 时, 按错误码拼出文案显示在弹窗里, 弹窗不关 - 用户能看到失败原因, 再决定重试还是取消.
 */

import { useState, useTransition } from "react";
import { Alert } from "./alert";
import { Button } from "./button";
import { Dialog, DialogActions } from "./dialog";
import { TrashIcon } from "./icons";
import { useT } from "@/components/layout/locale-provider";
import type { ActionResult } from "@/lib/action-result";
import { errorMessage } from "@askfolio/core/api";

// 不返回 (void) = 成功; 删除这类「已经不在了也算成功」的操作就不返回
export type ConfirmResult = ActionResult<unknown> | void;

// 每种语气的全部差异都在这张表里 (label / pending 是 ui 文案的键)
const TONES = {
  confirm: { variant: "primary", label: "confirm", pending: "working", icon: undefined, stretch: false },
  danger: { variant: "danger", label: "delete", pending: "deleting", icon: <TrashIcon />, stretch: true },
} as const;

export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  tone = "confirm",
  confirmLabel,
  action,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: React.ReactNode;
  tone?: keyof typeof TONES;
  /** 确认按钮的字 (比如「移除」); 不传就按语气用「确认」/「删除」 */
  confirmLabel?: string;
  action: () => Promise<ConfirmResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const button = TONES[tone];
  const dict = useT();
  const t = dict.ui;

  function close() {
    if (pending) return; // 进行中不允许关: 避免用户以为取消了, 其实请求已经发出去
    setError(null);
    onClose();
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result && !result.ok) setError(errorMessage(result.error, dict));
      else onClose();
    });
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      description={description}
      size="sm"
      closable={false}
      icon={button.icon}
      iconTone="danger"
    >
      {error && <Alert>{error}</Alert>}
      <DialogActions stretch={button.stretch}>
        {/* 默认聚焦 "取消": 误按回车不会执行操作 */}
        <Button variant="secondary" onClick={close} disabled={pending} data-autofocus>
          {t.cancel}
        </Button>
        <Button variant={button.variant} onClick={confirm} disabled={pending}>
          {pending ? t[button.pending] : (confirmLabel ?? t[button.label])}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// 描述里的操作对象
export function ConfirmSubject({ children }: { children: string }) {
  return (
    <span
      title={children}
      className="inline-block max-w-56 truncate rounded-lg border border-line bg-canvas px-2 py-0.5 align-bottom font-medium text-ink"
    >
      {children}
    </span>
  );
}
