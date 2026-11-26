/**
 * 登录那一刻调用的后端接口 (services/api/app/modules/auth/router_auth.py): "这个账号 / 手机号是我们的哪个用户".
 *
 * 为什么不用 lib/api/client.ts: 那个客户端每个请求都要从登录会话里取用户 id, 没登录就不发.
 * 这几个接口恰恰是在登录**之前**调的 (就是来回答 "是谁" 的), 所以单独一个客户端:
 * 同样带服务间密钥 (X-Internal-Key), 但不带 X-User-Id.
 *
 * 只在服务端运行: Auth.js 的回调 (route handler) 和 Server Action.
 * 不加 import "server-only": auth/config.ts 也会被 middleware 引用 (打包进 middleware),
 * 那里不认这个标记. 这个文件不被任何客户端组件引用, 密钥不会进浏览器.
 */

import createClient from "openapi-fetch";
import type { components, paths } from "@askfolio/core/api";
import { unwrap } from "@askfolio/core/api";

export type SignedInUser = components["schemas"]["SignedInUser"];

const INTERNAL_API_KEY = process.env.ASKFOLIO_INTERNAL_API_KEY;

const client = createClient<paths>({
  baseUrl: process.env.ASKFOLIO_API_URL ?? "http://localhost:8000",
  headers: INTERNAL_API_KEY ? { "X-Internal-Key": INTERNAL_API_KEY } : {},
});

/** GitHub / Google 授权成功后: 换成我们的用户 (老用户的 id 还是 "github:12345" 这种). 不传邮箱. */
export async function resolveOAuthUser(input: components["schemas"]["OAuthSignIn"]) {
  return unwrap(await client.POST("/auth/oauth", { body: input }));
}

/** 桌面 App 的窗口: 一次性登录码 + code_verifier 兑换出用户 (码只能用一次, 流程见 desktop.ts). */
export async function redeemAppSignInCode(code: string, codeVerifier: string) {
  return unwrap(await client.POST("/auth/app-codes/redeem", { body: { code, code_verifier: codeVerifier } }));
}

/** 一个用户现在的名字和头像 (绑定完会话仍然是这个人, 用它的资料) */
export async function getSignedInUser(userId: string) {
  return unwrap(await client.GET("/me", { headers: { "X-User-Id": userId } }));
}

/** 绑定 GitHub / Google: 授权回来后把这个第三方账号挂到这个用户名下 (流程见 bind.ts). 这时还没有会话, 用户 id 来自签过名的 cookie */
export async function bindOAuthAccount(userId: string, input: components["schemas"]["BindOAuth"]) {
  return unwrap(await client.POST("/me/sign-in-methods/oauth", { body: input, headers: { "X-User-Id": userId } }));
}

/** 扫码登录: 要一个二维码 (code_challenge 绑在上面, 流程见 qr.ts) */
export async function createQrLogin(codeChallenge: string, device: string) {
  return unwrap(await client.POST("/auth/qr", { body: { code_challenge: codeChallenge, device } }));
}

/** 扫码登录: 二维码现在的状态; App 确认后带着一次性登录码 */
export async function getQrLogin(id: string) {
  return unwrap(await client.GET("/auth/qr/{qr_id}", { params: { path: { qr_id: id } }, cache: "no-store" }));
}

/** 给手机号发验证码, 返回多少秒后才能再发. */
export async function sendPhoneCode(phone: string, clientIp: string | null) {
  return unwrap(await client.POST("/auth/phone/code", { body: { phone, client_ip: clientIp } }));
}

/** 核对验证码, 对了返回用户 (第一次登录时后端会新建). */
export async function verifyPhoneCode(phone: string, code: string) {
  return unwrap(await client.POST("/auth/phone/verify", { body: { phone, code } }));
}
