/**
 * 桌面端登录第 1 步 (在系统浏览器里打开): 发起 GitHub / Google 登录, 授权完回到 handoff.
 * port / state / code_challenge 是桌面 App 带来的 (它在本机开的端口, 它生成的随机串, PKCE), 原样带到 handoff.
 * 整个 OAuth 都在系统浏览器里走完: OAuth 的 state / PKCE cookie 和回调要在同一个浏览器里. 流程见 lib/auth/desktop.ts.
 */

import type { NextRequest } from "next/server";
import { signIn } from "@/lib/auth/config";
import { isCodeChallenge, loopbackCallback } from "@/lib/auth/desktop";
import { routes } from "@/lib/routes";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const provider = params.get("provider");
  const port = params.get("port");
  const state = params.get("state");
  const challenge = params.get("code_challenge");
  if ((provider !== "github" && provider !== "google") || !port || !state || !loopbackCallback(port, state) || !isCodeChallenge(challenge)) {
    return new Response("Bad request", { status: 400 });
  }
  // 成功时 signIn 抛出重定向 (到 GitHub / Google), 不会往下走
  await signIn(provider, { redirectTo: routes.desktop.handoff(port, state, challenge) });
}
