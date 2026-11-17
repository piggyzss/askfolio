"use client";

// 登录弹窗: 没登录时点 "新建" 弹出. 登录完回到 redirectTo
import { SignInOptions } from "./sign-in-options";
import { SignInArt } from "@/components/illustrations/scenes";
import { Dialog } from "@/components/ui/dialog";

export function SignInDialog({
  open,
  onClose,
  title,
  description,
  redirectTo,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: React.ReactNode;
  redirectTo: string;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} art={<SignInArt className="w-44" />}>
      <SignInOptions redirectTo={redirectTo} />
    </Dialog>
  );
}
