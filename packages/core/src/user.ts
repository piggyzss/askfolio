/**
 * 界面上显示的用户名, 网页 (顶栏, 桌面侧栏) 和手机 (学习页问候, 我的) 共用一条规则:
 *   名字 → 邮箱 → 手机号用户「用户 8000」(尾号) → 空
 * 手机端拿到的用户信息里没有邮箱 (后端不存), 所以手机上只会走到名字和尾号.
 */
export function displayName(user: { name?: string | null; email?: string | null; phoneLast4?: string | null }, phoneUser: (last4: string) => string): string {
  return user.name ?? user.email ?? (user.phoneLast4 ? phoneUser(user.phoneLast4) : "");
}
