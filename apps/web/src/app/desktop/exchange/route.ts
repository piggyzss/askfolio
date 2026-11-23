/**
 * 桌面端登录第 3 步 (在桌面窗口里打开): 拿一次性登录码 + code_verifier 登录 ("desktop" 登录方式: 去后端兑换出用户,
 * 见 lib/auth/config.ts), 会话 cookie 写在桌面窗口里, 然后到 next. 码过期 / 用过了 / 不对: 回登录页, 提示重新登录.
 */

import { AuthError } from "next-auth";
import { NextResponse, type NextRequest } from "next/server";
import { signIn } from "@/lib/auth/config";
import { safeRedirect } from "@/lib/auth/redirect";
import { routes } from "@/lib/routes";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  // next 来自地址栏: 和登录页的 callbackUrl 走同一道检查, 只能是站内地址
  const next = safeRedirect(params.get("next"), request.headers.get("host"));
  try {
    // 成功时 signIn 抛出重定向 (到 next), 不会往下走
    await signIn("desktop", { code: params.get("code") ?? "", verifier: params.get("verifier") ?? "", redirectTo: next });
  } catch (e) {
    if (!(e instanceof AuthError)) throw e;
    const login = new URL(routes.login(next), request.url);
    login.searchParams.set("error", "DesktopHandoff");
    return NextResponse.redirect(login);
  }
}
