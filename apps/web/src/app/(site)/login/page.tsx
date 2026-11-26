/**
 * 登录页 (直接访问需要登录的页面时会被带到这里; 首页的入口在右上角和创建弹窗里).
 * 宽屏两栏: 左边淡紫面板里扫码登录 (components/auth/qr-sign-in.tsx), 右边其他登录方式 (components/auth/sign-in-options.tsx):
 *   - 手机号验证码: 发码和登录都是 Server Action, 成功后跳回 callbackUrl
 *   - GitHub / Google: 每个按钮是一个 form + Server Action, 点击后在服务端调 signIn,
 *     Auth.js 把浏览器重定向到授权页, 授权完回到 /api/auth/callback/<provider>,
 *     签发会话 cookie, 再跳回 callbackUrl (用户原本想去的页面). 这两个按钮在 JS 加载前就能用
 */

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { QrSignIn } from "@/components/auth/qr-sign-in";
import { SignInOptions } from "@/components/auth/sign-in-options";
import { SignInArt } from "@/components/illustrations/scenes";
import { Alert } from "@/components/ui/alert";
import { Eyebrow } from "@/components/ui/eyebrow";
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

  // 宽屏两栏 (一屏放得下, 不用滚动): 左边一块和右栏等高的淡紫面板 = 扫码登录 (插画 + 二维码),
  // 右边标题 + 其他登录方式. 手机上只有右栏 (在手机上扫自己屏幕上的码没有意义), 插画回到标题上面.
  // 试过的布局见 docs/product/design-log.md (2026-11-24 网页版的 Learn 只给 App 用户)
  return (
    <section className="mx-auto max-w-sm animate-rise md:grid md:max-w-4xl md:grid-cols-[5fr_6fr] md:gap-12 md:pt-4">
      <div className="hidden rounded-2xl bg-brand-wash p-8 md:flex md:flex-col md:items-center md:justify-center">
        <SignInArt className="mb-4 w-36" />
        <Eyebrow>{t.qr.eyebrow}</Eyebrow>
        <p className="mt-2 mb-6 text-xl font-medium tracking-[-0.01em] text-ink">{t.qr.panelTitle}</p>
        <QrSignIn redirectTo={redirectTo} />
      </div>
      <div className="md:py-4">
        <SignInArt className="mx-auto mb-6 w-44 md:hidden" />
        <PageHeader
          eyebrow={t.login.eyebrow}
          title={t.login.title}
          description={<Rich text={t.login.description} em="text-ink" />}
        />
        <div className="mt-8">
          <SignInOptions redirectTo={redirectTo} />
        </div>
        {error && <Alert className="mt-5">{known ? t.errors[known] : t.errors.failed}</Alert>}
        <p className="mt-6 text-xs leading-relaxed text-graphite">{t.login.privacy}</p>
      </div>
    </section>
  );
}
