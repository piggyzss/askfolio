/**
 * 登录那一刻调用的后端接口 (services/api/app/routers/auth.py): "这个账号 / 手机号是我们的哪个用户".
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
import { ApiError, toErrorBody } from "@askfolio/core/api";

export type SignedInUser = components["schemas"]["SignedInUser"];

const INTERNAL_API_KEY = process.env.ASKFOLIO_INTERNAL_API_KEY;

const client = createClient<paths>({
  baseUrl: process.env.ASKFOLIO_API_URL ?? "http://localhost:8000",
  headers: INTERNAL_API_KEY ? { "X-Internal-Key": INTERNAL_API_KEY } : {},
});

function unwrap<T>(result: { data?: { data: T }; error?: unknown; response: Response }): T {
  if (result.error !== undefined || result.data === undefined) {
    throw new ApiError(result.response.status, toErrorBody(result.error, result.response.status));
  }
  return result.data.data;
}

/** GitHub / Google 授权成功后: 换成我们的用户 (老用户的 id 还是 "github:12345" 这种). 不传邮箱. */
export async function resolveOAuthUser(input: components["schemas"]["OAuthSignIn"]) {
  return unwrap(await client.POST("/auth/oauth", { body: input }));
}

/** 给手机号发验证码, 返回多少秒后才能再发. */
export async function sendPhoneCode(phone: string, clientIp: string | null) {
  return unwrap(await client.POST("/auth/phone/code", { body: { phone, client_ip: clientIp } }));
}

/** 核对验证码, 对了返回用户 (第一次登录时后端会新建). */
export async function verifyPhoneCode(phone: string, code: string) {
  return unwrap(await client.POST("/auth/phone/verify", { body: { phone, code } }));
}
