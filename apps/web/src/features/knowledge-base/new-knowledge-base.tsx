"use client";

/**
 * "新建知识库" 入口: 点击后弹出表单 (名称, 描述, 可见性).
 *   默认是一个主按钮; 传 trigger 时由调用方渲染触发区域 (空状态里的示例卡片),
 *   trigger 拿到 open 函数, 自己决定点哪里打开弹窗;
 *   defaults 用来预填表单 (空状态里的 "示例想法").
 *
 * 没登录时点击: 先弹登录框; 登录完带着 ?create=1 回到首页, autoOpen 让表单弹窗自动打开,
 * 用户不需要再点一次.
 */

import { useCallback, useState } from "react";
import { KnowledgeBaseForm } from "./form";
import { SignInDialog } from "@/components/auth/sign-in-dialog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { NewFolderArt } from "@/components/illustrations/scenes";
import { PlusIcon } from "@/components/ui/icons";
import { createKnowledgeBaseAction } from "./actions";
import type { KnowledgeBaseFormValues } from "./form-schema";
import { routes } from "@/lib/routes";

export function NewKnowledgeBase({
  signedIn,
  autoOpen = false,
  defaults,
  trigger,
}: {
  signedIn: boolean;
  autoOpen?: boolean;
  defaults?: KnowledgeBaseFormValues;
  /** 自定义触发区域: 拿到 open, 返回要渲染的东西; 不传就是默认的主按钮 */
  trigger?: (open: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(signedIn && autoOpen);
  const close = useCallback(() => {
    setOpen(false);
    // 去掉地址栏里的 ?create=1: 否则刷新页面弹窗又会自己打开
    if (autoOpen) window.history.replaceState(null, "", routes.home);
  }, [autoOpen]);

  return (
    <>
      {trigger ? (
        trigger(() => setOpen(true))
      ) : (
        <Button onClick={() => setOpen(true)}>
          <PlusIcon />
          New knowledge base
        </Button>
      )}

      {signedIn ? (
        <Dialog
          open={open}
          onClose={close}
          title="New knowledge base"
          description="Upload documents to it next. You can change these settings any time."
          art={<NewFolderArt className="w-36" />}
        >
          <KnowledgeBaseForm
            action={createKnowledgeBaseAction}
            defaults={defaults}
            submitLabel="Create"
            pendingLabel="Creating…"
            onCancel={close}
          />
        </Dialog>
      ) : (
        <SignInDialog
          open={open}
          onClose={close}
          title="Sign in to create"
          description="Knowledge bases belong to your account. We'll bring you right back."
          redirectTo={routes.homeWithCreate}
        />
      )}
    </>
  );
}
