import type { CurrentUser } from "@/lib/auth/session";

/** 界面上显示的用户名: 名字 → 邮箱 → 手机号用户 "用户 8000" (尾号). 网页顶栏和桌面侧栏共用 */
export function userDisplayName(user: CurrentUser, t: { phoneUser: (last4: string) => string }): string {
  return user.name ?? user.email ?? (user.phoneLast4 ? t.phoneUser(user.phoneLast4) : "");
}
