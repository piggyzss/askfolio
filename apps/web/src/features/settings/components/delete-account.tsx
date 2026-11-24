"use client";

/**
 * 设置页「个人资料」最下面: 注销账号. 一个次按钮 → 确认弹窗 (删除语气) → 删完退出登录回首页.
 * App Store 要求能在 App 里注销账号 (审核指南 5.1.1(v)); 网页和桌面端也给同样的入口.
 */

import { useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteAccountAction } from "../actions";

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const t = useT().settings.account;
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} className="text-remove">
        {t.delete}
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        tone="danger"
        title={t.confirmTitle}
        description={t.confirmBody}
        action={deleteAccountAction}
      />
    </>
  );
}
