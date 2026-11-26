"use client";

/**
 * GitHub / Google 两个登录按钮 (放在 SignInOptions 里, 手机号登录的下面).
 * 上次在这台浏览器上用的那种标 "上次使用" (last-sign-in.ts): 不同的登录方式是不同的账号, 选错了会进到空账号里.
 * 客户端组件只是为了用 useT() 取按钮文案; 服务端组件里照样能直接渲染.
 * 按钮仍是 form + Server Action: JS 加载前 (服务端渲染出的 HTML) 就能提交.
 * 在桌面 App 的窗口里 (lib/desktop.ts): 不提交表单, 请桌面 App 打开系统浏览器去登录
 * (Google 不允许在 App 内嵌的网页里登录), 这里显示一句 "在浏览器里完成登录".
 */

import { useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { signInAction } from "@/lib/auth/actions";
import { desktopBridge } from "@/lib/desktop";
import { rememberSignIn, type SignInMethod } from "./last-sign-in";

export function SignInButtons({
  redirectTo,
  lastUsed = null,
}: {
  redirectTo: string;
  /** 上次在这台浏览器上用的登录方式: 给它标 "上次使用" */
  lastUsed?: SignInMethod | null;
}) {
  const t = useT().auth;
  // 桌面 App 里: 已经打开了系统浏览器, 等用户在那边登录完
  const [inBrowser, setInBrowser] = useState(false);

  const submit = (provider: "github" | "google") => (event: React.FormEvent) => {
    rememberSignIn(provider);
    const desktop = desktopBridge();
    if (!desktop) return; // 普通浏览器: 照常提交表单
    event.preventDefault();
    setInBrowser(true);
    void desktop.signIn(provider, redirectTo);
  };

  return (
    <div className="flex flex-col gap-3">
      <form action={signInAction.bind(null, "github", redirectTo)} onSubmit={submit("github")}>
        <ProviderButton label={t.continueWithGithub} icon={<GitHubMark />} last={lastUsed === "github"} />
      </form>
      <form action={signInAction.bind(null, "google", redirectTo)} onSubmit={submit("google")}>
        <ProviderButton label={t.continueWithGoogle} icon={<GoogleMark />} last={lastUsed === "google"} />
      </form>
      {inBrowser && (
        <p className="text-center text-sm text-graphite" role="status">
          {t.finishInBrowser}
        </p>
      )}
    </div>
  );
}

/** 上次用的那种: 边框淡淡的品牌紫, 按钮右侧一个 "上次使用" 小标签 (淡紫底), 看得到又不抢主按钮 */
function ProviderButton({ label, icon, last }: { label: string; icon: React.ReactNode; last: boolean }) {
  return (
    <Button type="submit" variant="secondary" size="lg" className={`relative w-full ${last ? "border-brand/40" : ""}`}>
      {icon}
      {label}
      {last && <LastUsedTag className="absolute right-3" />}
    </Button>
  );
}

/** "上次使用" 小标签: 第三方按钮里, 和手机号表单上方共用 */
export function LastUsedTag({ className = "" }: { className?: string }) {
  const t = useT().auth;
  return (
    <span className={`rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand ${className}`}>{t.lastUsed}</span>
  );
}

// 第三方登录按钮按各平台的品牌规范使用官方标志
export function GitHubMark() {
  return (
    <svg className="size-[18px] text-ink" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12.02c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-1.97c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.53 11.53 0 0 0 23.5 12.02C23.5 5.65 18.35.5 12 .5z" />
    </svg>
  );
}

export function GoogleMark() {
  return (
    <svg className="size-[18px]" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4.01-3.1z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.1C6.22 6.88 8.87 4.77 12 4.77z" />
    </svg>
  );
}
