/**
 * 界面上显示的用户名, 网页 (顶栏, 桌面侧栏) 和手机 (学习页问候, 我的) 共用一条规则:
 *   名字 → 邮箱 → 手机号用户「用户 8000」(尾号) → 空
 * 手机端拿到的用户信息里没有邮箱 (后端不存), 所以手机上只会走到名字和尾号.
 */
export function displayName(user: { name?: string | null; email?: string | null; phoneLast4?: string | null }, phoneUser: (last4: string) => string): string {
  return user.name ?? user.email ?? (user.phoneLast4 ? phoneUser(user.phoneLast4) : "");
}

/**
 * 昵称 (网页设置页和手机「我的」共用):
 *   shownName      现在显示的名字 (昵称输入框的初始值): 自己设过的昵称, 没设过就是登录方式带来的名字
 *   nicknameToSave 要存的昵称: 空, 或者和登录方式带来的名字一样 = 不自定义 (存 null), 以后那边改名这里跟着变
 */
type NicknameProfile = { nickname?: string | null; provider_name?: string | null };

export function shownName(profile: NicknameProfile): string {
  return profile.nickname ?? profile.provider_name ?? "";
}

export function nicknameToSave(value: string, profile: NicknameProfile | null): string | null {
  const v = value.trim();
  return v && v !== profile?.provider_name ? v : null;
}
