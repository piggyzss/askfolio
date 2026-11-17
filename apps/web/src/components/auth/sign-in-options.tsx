"use client";

/**
 * 登录方式: 上面是手机号验证码 (国内用户最常用, 一进来就能填), "或" 下面是 GitHub / Google.
 * 登录页和 "创建知识库时弹出的登录弹窗" 共用.
 *
 * 手机号登录由开关控制 (lib/features.ts): 线上配好短信服务之前不显示, 只剩两个第三方按钮.
 */

import { PhoneSignInForm } from "./phone-sign-in-form";
import { SignInButtons } from "./sign-in-buttons";
import { useT } from "@/components/layout/locale-provider";
import { PHONE_SIGN_IN_ENABLED } from "@/lib/features";

export function SignInOptions({ redirectTo }: { redirectTo: string }) {
  const t = useT().auth;
  if (!PHONE_SIGN_IN_ENABLED) return <SignInButtons redirectTo={redirectTo} />;
  return (
    <div>
      <PhoneSignInForm redirectTo={redirectTo} />
      <div className="my-6 flex items-center gap-3 text-xs text-graphite">
        <span className="h-px flex-1 bg-line" />
        {t.or}
        <span className="h-px flex-1 bg-line" />
      </div>
      <SignInButtons redirectTo={redirectTo} />
    </div>
  );
}
