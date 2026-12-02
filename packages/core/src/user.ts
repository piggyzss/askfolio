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

/** 登录方式 (设置页「登录方式」, 账号绑定) */
export type SignInProvider = "phone" | "github" | "google" | "apple";

/**
 * 「登录方式」列表里显示哪几行, 按固定顺序 (手机号 → GitHub → Google → Apple):
 * 已经绑定的一定显示 (能解绑); 没绑的只在这一端能绑时显示 (bindable: 网页是手机号 (开着手机号登录时) + GitHub + Google;
 * Apple 只能在 iPhone 上绑).
 */
export function signInRows(bound: readonly SignInProvider[], bindable: readonly SignInProvider[]): SignInProvider[] {
  const order: SignInProvider[] = ["phone", "github", "google", "apple"];
  return order.filter((p) => bound.includes(p) || bindable.includes(p));
}

/** 只剩一种登录方式时不能解绑 (不然就登不进来了; 后端也会拦) */
export const canUnlink = (bound: readonly unknown[]) => bound.length > 1;
