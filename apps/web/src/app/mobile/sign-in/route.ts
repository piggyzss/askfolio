/**
 * 手机 App 登录第 1 步 (App 用系统浏览器打开): 发起 GitHub / Google 登录, 授权完回到 handoff.
 * code_challenge / redirect_uri 是 App 带来的, 原样带到 handoff. 流程见 lib/auth/mobile.ts.
 */

import type { NextRequest } from "next/server";
import { signIn } from "@/lib/auth/config";
import { appRedirect, isCodeChallenge } from "@/lib/auth/mobile";
import { routes } from "@/lib/routes";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const provider = params.get("provider");
  const challenge = params.get("code_challenge");
  const redirectUri = appRedirect(params.get("redirect_uri"));
  if ((provider !== "github" && provider !== "google") || !isCodeChallenge(challenge) || !redirectUri) {
    return new Response("Bad request", { status: 400 });
  }
  // 成功时 signIn 抛出重定向 (到 GitHub / Google), 不会往下走
  await signIn(provider, { redirectTo: routes.mobile.handoff(challenge, redirectUri) });
}
