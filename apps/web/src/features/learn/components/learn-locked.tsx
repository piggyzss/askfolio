"use client";

/**
 * 网页版的 Learn 只给 App 用户. 后端回「Learn 需要 App」(4030601) 时, Learn 标签和学习报告 / 复习 / 模拟卷页
 * 都换成这一块. 样子和扫码的说明在共用的 AppLocked 里 (设置页的「连接」也用它), 这里只给 Learn 的插画和文案.
 */

import { AppLocked } from "@/components/auth/app-locked";
import { LearnArt } from "@/components/illustrations/scenes";
import { useT } from "@/components/layout/locale-provider";

export function LearnLocked({ redirectTo }: { redirectTo: string }) {
  return <AppLocked art={<LearnArt className="w-40" />} copy={useT().learn.locked} redirectTo={redirectTo} />;
}
