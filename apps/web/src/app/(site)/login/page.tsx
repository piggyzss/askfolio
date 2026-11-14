/**
 * 登录页 (直接访问需要登录的页面时会被带到这里; 首页的入口在右上角和创建弹窗里).
 * 两个按钮各是一个 form + Server Action: 点击后在服务端调 signIn,
 * Auth.js 把浏览器重定向到 GitHub / Google 的授权页, 授权完回到 /api/auth/callback/<provider>,
 * 签发会话 cookie, 再跳回 callbackUrl (用户原本想去的页面).
 *
 * 整个过程不需要客户端 JS: 没有 "use client", 按钮在 JS 加载前就能用.
 */

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignInButtons } from "@/components/auth/sign-in-buttons";
import { SignInArt } from "@/components/illustrations/scenes";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { safeRedirect } from "@/lib/auth/redirect";
import { getUserId } from "@/lib/auth/session";

// Auth.js 失败时会带 ?error=<代码> 跳回这里. 只把常见的几种翻译成人话, 其余统一兜底
const ERRORS: Record<string, string> = {
  OAuthAccountNotLinked: "This email is already used by another sign-in method. Use the one you signed up with.",
  AccessDenied: "Access was denied. Please try again.",
  Configuration: "Sign-in isn't configured on the server yet.",
};

type Props = { searchParams: Promise<{ callbackUrl?: string; error?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { callbackUrl, error } = await searchParams;
  // callbackUrl 来自地址栏, 任何人都能改: 统一走 lib/auth/redirect 的检查
  const redirectTo = safeRedirect(callbackUrl, (await headers()).get("host"));

  // 已经登录就别停在登录页
  if (await getUserId()) redirect(redirectTo);

  return (
    <section className="mx-auto max-w-sm animate-rise pt-2 md:pt-8">
      <SignInArt className="mx-auto mb-6 w-52" />
      <PageHeader
        eyebrow="Welcome"
        title="Sign in to Askfolio"
        description={
          <>
            Your knowledge bases are <span className="text-ink">private to your account</span>. Pick a provider to
            continue.
          </>
        }
      />

      <div className="mt-8">
        <SignInButtons redirectTo={redirectTo} />
      </div>

      {error && (
        <Alert className="mt-5">{ERRORS[error] ?? "Sign-in failed. Please try again."}</Alert>
      )}

      <p className="mt-8 text-sm text-graphite">
        We only read your name, email and avatar. GitHub and Google accounts are kept separate, even with the same email.
      </p>
    </section>
  );
}
