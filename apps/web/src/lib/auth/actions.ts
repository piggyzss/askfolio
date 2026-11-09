"use server";

/**
 * 登录 / 退出的 Server Actions. 服务端组件 (登录页, 顶栏) 和客户端组件 (登录弹窗) 都能调用.
 *
 * 它们不调 FastAPI, 只和 Auth.js 打交道: 属于 "身份" 这件事, 所以和其他鉴权代码放在 lib/auth/ 下,
 * 而不是放在某个页面旁边.
 */

import { headers } from "next/headers";
import { signIn, signOut } from "./config";
import { safeRedirect } from "./redirect";
import { routes } from "@/lib/routes";

type SignInProvider = "github" | "google";

export async function signInAction(provider: SignInProvider, redirectTo: string) {
  // redirectTo 是客户端传来的 (会被序列化进请求), 不能信任 - 和登录页的 callbackUrl 走同一道检查
  const target = safeRedirect(redirectTo, (await headers()).get("host"));
  await signIn(provider, { redirectTo: target });
}

export async function signOutAction() {
  await signOut({ redirectTo: routes.home });
}
