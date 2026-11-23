import { displayName } from "@askfolio/core/user";

import type { CurrentUser } from "@/lib/auth/session";

/** 界面上显示的用户名 (规则在 @askfolio/core/user, 和手机端同一条). 网页顶栏和桌面侧栏共用 */
export function userDisplayName(user: CurrentUser, t: { phoneUser: (last4: string) => string }): string {
  return displayName(user, t.phoneUser);
}
