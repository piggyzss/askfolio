"use client";

/**
 * 确认弹窗。每个确认弹窗只需要给 title 和 description，按钮是固定的两套：
 *   tone="confirm"  蓝色（主题色）Confirm —— 普通的「确定要这样做吗」
 *   tone="danger"   红色 Delete             —— 删除等不可撤销的操作
 * 不允许各处自定义按钮文案和颜色：同一类操作长得一样，用户扫一眼就知道后果。
 *
 * action 是一个 Server Action（已经 bind 好参数）。成功后关闭弹窗；
 * action 里 redirect 了（比如删完知识库回首页）就直接跳走。
 * 返回 { error } 时显示在弹窗里，弹窗不关 —— 用户能看到失败原因，再决定重试还是取消。
 */

import { useState, useTransition } from "react";
import { Alert } from "./alert";
import { Button } from "./button";
import { Dialog, DialogActions } from "./dialog";

export type ConfirmResult = { error?: string } | void;

const TONES = {
  confirm: { variant: "primary", label: "Confirm", pending: "Working…" },
  danger: { variant: "danger", label: "Delete", pending: "Deleting…" },
} as const;

export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  tone = "confirm",
  action,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: React.ReactNode;
  tone?: keyof typeof TONES;
  action: () => Promise<ConfirmResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const button = TONES[tone];

  function close() {
    if (pending) return; // 进行中不允许关：避免用户以为取消了，其实请求已经发出去
    setError(null);
    onClose();
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result?.error) setError(result.error);
      else onClose();
    });
  }

  return (
    <Dialog open={open} onClose={close} title={title} description={description} size="sm" closable={false}>
      {error && <Alert>{error}</Alert>}
      <DialogActions>
        {/* 默认聚焦「取消」：误按回车不会执行操作 */}
        <Button variant="secondary" onClick={close} disabled={pending} data-autofocus>
          Cancel
        </Button>
        <Button variant={button.variant} onClick={confirm} disabled={pending}>
          {pending ? button.pending : button.label}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
