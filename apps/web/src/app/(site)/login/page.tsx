/**
 * 登录页 (直接访问需要登录的页面时会被带到这里; 首页的入口在右上角和创建弹窗里).
 * 两种登录 (见 components/auth/sign-in-options.tsx):
 *   - 手机号验证码: 发码和登录都是 Server Action, 成功后跳回 callbackUrl
 *   - GitHub / Google: 每个按钮是一个 form + Server Action, 点击后在服务端调 signIn,
 *     Auth.js 把浏览器重定向到授权页, 授权完回到 /api/auth/callback/<provider>,
 *     签发会话 cookie, 再跳回 callbackUrl (用户原本想去的页面). 这两个按钮在 JS 加载前就能用
 */

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignInOptions } from "@/components/auth/sign-in-options";
import { SignInArt } from "@/components/illustrations/scenes";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { Rich } from "@/components/ui/rich";
import { safeRedirect } from "@/lib/auth/redirect";
import { getUserId } from "@/lib/auth/session";
import { getT } from "@/lib/i18n-server";

// Auth.js 失败时会带 ?error=<代码> 跳回这里. 只把常见的几种翻译成人话 (文案在 auth.errors), 其余统一兜底
// DesktopHandoff: 桌面端的一次性登录码过期了 / 用过了 / 不对 (app/desktop/exchange)
const KNOWN_ERRORS = ["OAuthAccountNotLinked", "AccessDenied", "Configuration", "DesktopHandoff"] as const;

type Props = { searchParams: Promise<{ callbackUrl?: string; error?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { callbackUrl, error } = await searchParams;
  // callbackUrl 来自地址栏, 任何人都能改: 统一走 lib/auth/redirect 的检查
  const redirectTo = safeRedirect(callbackUrl, (await headers()).get("host"));

  // 已经登录就别停在登录页
  if (await getUserId()) redirect(redirectTo);
  const t = (await getT()).auth;
  const known = KNOWN_ERRORS.find((code) => code === error);

  return (
    <section className="mx-auto max-w-sm animate-rise pt-2 md:pt-8">
      <SignInArt className="mx-auto mb-6 w-52" />
      <PageHeader
        eyebrow={t.login.eyebrow}
        title={t.login.title}
        description={<Rich text={t.login.description} em="text-ink" />}
      />

      <div className="mt-8">
        <SignInOptions redirectTo={redirectTo} />
      </div>

      {error && (
        <Alert className="mt-5">{known ? t.errors[known] : t.errors.failed}</Alert>
      )}

      <p className="mt-8 text-sm text-graphite">{t.login.privacy}</p>
    </section>
  );
}
