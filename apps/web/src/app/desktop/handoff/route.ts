/**
 * 桌面端登录第 2 步 (系统浏览器里, 已经登录): 替桌面 App 问后端要一个一次性登录码 (和它的 code_challenge 绑定),
 * 跳回桌面 App 在本机开的端口. 只跳 http://127.0.0.1:端口/callback (loopbackCallback 检查), 登录码不会被送到别的网站.
 * 还没登录 (比如用户直接打开了这个地址): 先去登录, 登录完回到这里.
 * 要码失败 (后端连不上等): 跳回时带 error, 桌面 App 提示重试. 和手机 App 的 /mobile/handoff 是同一套.
 */

import { NextResponse, type NextRequest } from "next/server";
import { createAppSignInCode } from "@/lib/api/client";
import { auth } from "@/lib/auth/config";
import { isCodeChallenge, loopbackCallback } from "@/lib/auth/desktop";
import { routes } from "@/lib/routes";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const state = params.get("state");
  const challenge = params.get("code_challenge");
  const callback = loopbackCallback(params.get("port"), state);
  if (!callback || !state || !isCodeChallenge(challenge)) return new Response("Bad request", { status: 400 });

  const session = await auth();
  if (!session?.user) {
    const here = `${request.nextUrl.pathname}${request.nextUrl.search}`;
    return NextResponse.redirect(new URL(routes.login(here), request.url));
  }
  const target = new URL(callback);
  target.searchParams.set("state", state);
  try {
    const { code } = await createAppSignInCode(challenge);
    target.searchParams.set("code", code);
  } catch {
    target.searchParams.set("error", "handoff_failed");
  }
  return NextResponse.redirect(target);
}
