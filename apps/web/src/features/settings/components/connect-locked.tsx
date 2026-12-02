"use client";

/**
 * 设置页「连接」(个人访问令牌 + MCP) 只给 App 用户. 后端回「需要 App」(4030503) 时, 令牌列表整块换成这一块.
 * 样子和扫码的说明在共用的 AppLocked 里 (Learn 也用它), 这里只给插画和文案; 扫码登录后回到「连接」.
 */

import { AppLocked } from "@/components/auth/app-locked";
import { AskArt } from "@/components/illustrations/scenes";
import { useT } from "@/components/layout/locale-provider";
import { routes } from "@/lib/routes";

export function ConnectLocked() {
  return (
    <AppLocked art={<AskArt className="w-40" />} copy={useT().settings.connect.locked} redirectTo={routes.settingsConnect} />
  );
}
