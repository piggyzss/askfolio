/**
 * 桌面端登录第 2 步 (系统浏览器里, 已经登录): 签一个一次性凭证, 跳回桌面 App 在本机开的端口.
 * 只跳 http://127.0.0.1:端口/callback (loopbackCallback 检查), 凭证不会被送到别的网站.
 * 还没登录 (比如用户直接打开了这个地址): 先去登录, 登录完回到这里.
 */

import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/config";
import { createHandoffCode, loopbackCallback } from "@/lib/auth/desktop";
import { routes } from "@/lib/routes";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const state = params.get("state");
  const callback = loopbackCallback(params.get("port"), state);
  if (!callback || !state) return new Response("Bad request", { status: 400 });

  const session = await auth();
  if (!session?.user) {
    const here = `${request.nextUrl.pathname}${request.nextUrl.search}`;
    return NextResponse.redirect(new URL(routes.login(here), request.url));
  }
  const code = await createHandoffCode({
    id: session.user.id,
    name: session.user.name ?? null,
    image: session.user.image ?? null,
    phoneLast4: session.user.phoneLast4,
  });
  const target = new URL(callback);
  target.searchParams.set("code", code);
  target.searchParams.set("state", state);
  return NextResponse.redirect(target);
}
