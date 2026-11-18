/**
 * 手机 App 登录第 2 步 (系统浏览器里, 已经登录): 替 App 问后端要一个一次性登录码, 跳回 App.
 * 还没登录 (比如直接打开了这个地址): 先去登录, 登录完回到这里.
 * 要码失败 (后端连不上等): 跳回 App 时带 error, App 提示重试.
 */

import { NextResponse, type NextRequest } from "next/server";
import { createAppSignInCode } from "@/lib/api/client";
import { auth } from "@/lib/auth/config";
import { appRedirect, isCodeChallenge } from "@/lib/auth/mobile";
import { routes } from "@/lib/routes";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const challenge = params.get("code_challenge");
  const redirectUri = appRedirect(params.get("redirect_uri"));
  if (!isCodeChallenge(challenge) || !redirectUri) return new Response("Bad request", { status: 400 });

  const session = await auth();
  if (!session?.user) {
    const here = `${request.nextUrl.pathname}${request.nextUrl.search}`;
    return NextResponse.redirect(new URL(routes.login(here), request.url));
  }
  const target = new URL(redirectUri);
  try {
    const { code } = await createAppSignInCode(challenge);
    target.searchParams.set("code", code);
  } catch {
    target.searchParams.set("error", "handoff_failed");
  }
  // 跳到 askfolio:// 这种自定义协议: 浏览器把它交给系统, 系统打开 App
  return NextResponse.redirect(target);
}
