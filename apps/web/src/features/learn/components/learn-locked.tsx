"use client";

/**
 * 网页版的 Learn 只给 App 用户 (在手机 App 里登录过 = 买过 App; 规则见 docs/ideas/account/app-unlock-qr-login.md).
 * 后端回「Learn 需要 App」(4030601) 时, Learn 标签和学习报告页都换成这一块:
 *   插画 + 一句话说明 + 「已经有 App 了？」扫码登录.
 * 扫码是给「App 和网页用了不同登录方式」的人的: 扫完网页就换成 App 里那个账号, Learn 直接能用.
 * 用同一种方式登录的人不用扫码: 在 App 里登录一次, 回来刷新就好.
 */

import { QrSignIn } from "@/components/auth/qr-sign-in";
import { LearnArt } from "@/components/illustrations/scenes";
import { useT } from "@/components/layout/locale-provider";
import { Rich } from "@/components/ui/rich";

export function LearnLocked({ redirectTo }: { redirectTo: string }) {
  const t = useT().learn.locked;
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
      <LearnArt className="w-40" />
      <h2 className="mt-4 text-lg text-ink">{t.title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-balance text-graphite">
        <Rich text={t.body} em="text-ink" />
      </p>
      {/* 扫码只在宽屏: 手机浏览器上扫不了自己屏幕上的码 */}
      <div className="mt-10 hidden w-full max-w-sm border-t border-line pt-8 md:block">
        <p className="text-sm text-ink">{t.scanTitle}</p>
        <p className="mt-1 mb-5 text-sm text-balance text-graphite">{t.scanBody}</p>
        <QrSignIn redirectTo={redirectTo} />
      </div>
    </div>
  );
}
