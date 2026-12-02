"use client";

/**
 * 「这个功能随 App 提供」的解锁说明: App 用户 (在手机 App 里登录过 = 买过 App) 才有的功能,
 * 后端回「需要 App」时整块换成它. 现在用在两处:
 *   Learn (LearnLocked, 后端 4030601)   设置页的「连接」(个人访问令牌 + MCP, 后端 4030503)
 * 规则见 docs/ideas/account/app-unlock-qr-login.md.
 *
 * 插画 + 标题 + 一句话说明 + 「已经有 App 了？」扫码登录.
 * 扫码是给「App 和网页用了不同登录方式」的人的: 扫完网页就换成 App 里那个账号, 回到 redirectTo 直接能用.
 * 用同一种方式登录的人不用扫码: 在 App 里登录一次, 回来刷新就好.
 */

import type { ReactNode } from "react";
import { QrSignIn } from "@/components/auth/qr-sign-in";
import { Rich } from "@/components/ui/rich";

export type AppLockedCopy = {
  title: string;
  /** 可以用 *星号* 标出墨色强调的短语 (Rich) */
  body: string;
  scanTitle: string;
  scanBody: string;
};

export function AppLocked({ art, copy, redirectTo }: { art: ReactNode; copy: AppLockedCopy; redirectTo: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
      {art}
      <h2 className="mt-4 text-lg text-ink">{copy.title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-balance text-graphite">
        <Rich text={copy.body} em="text-ink" />
      </p>
      {/* 扫码只在宽屏: 手机浏览器上扫不了自己屏幕上的码 */}
      <div className="mt-10 hidden w-full max-w-sm border-t border-line pt-8 md:block">
        <p className="text-sm text-ink">{copy.scanTitle}</p>
        <p className="mt-1 mb-5 text-sm text-balance text-graphite">{copy.scanBody}</p>
        <QrSignIn redirectTo={redirectTo} />
      </div>
    </div>
  );
}
