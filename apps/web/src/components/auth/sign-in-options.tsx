"use client";

/**
 * 登录方式: 上面是手机号验证码 (国内用户最常用, 一进来就能填), "或" 下面是 GitHub / Google.
 * 登录页和 "创建知识库时弹出的登录弹窗" 共用.
 *
 * 扫码登录 (qr-sign-in.tsx) 不在这里: 只在登录页宽屏的左栏 (见 app/(site)/login/page.tsx); 弹窗太窄, 不放.
 *
 * 手机号登录由开关控制 (lib/features.ts): 线上配好短信服务之前不显示, 只剩两个第三方按钮.
 */

import { PhoneSignInForm } from "./phone-sign-in-form";
import { useLastSignIn } from "./last-sign-in";
import { LastUsedTag, SignInButtons } from "./sign-in-buttons";
import { useT } from "@/components/layout/locale-provider";
import { useFeatures } from "@/components/layout/features-provider";

export function SignInOptions({ redirectTo }: { redirectTo: string }) {
  const t = useT().auth;
  const phoneSignIn = useFeatures().phone_sign_in;
  // 上次在这台浏览器上用的登录方式: 给它标 "上次使用" (手机号标在表单上方, 第三方标在按钮里)
  const last = useLastSignIn();
  if (!phoneSignIn) return <SignInButtons redirectTo={redirectTo} lastUsed={last} />;
  return (
    <div>
      {last === "phone" && <LastUsedTag className="mb-2 inline-block" />}
      <PhoneSignInForm redirectTo={redirectTo} />
      <div className="my-6 flex items-center gap-3 text-xs text-graphite">
        <span className="h-px flex-1 bg-line" />
        {t.or}
        <span className="h-px flex-1 bg-line" />
      </div>
      <SignInButtons redirectTo={redirectTo} lastUsed={last} />
    </div>
  );
}
