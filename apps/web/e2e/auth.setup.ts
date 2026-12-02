/**
 * 测试用户登录: 不走 GitHub / Google (测试里点不了第三方授权页), 而是直接签一个会话 cookie.
 *
 * Auth.js 的会话就是一个用 AUTH_SECRET 加密的 JWT (见 src/lib/auth/config.ts):
 * 用同一把密钥、同样的格式签一个, 服务端就认为这个浏览器已经登录. 用户 id 写在 uid 字段里.
 * 只在本地用: AUTH_SECRET 从 .env.local 读, 生成的 cookie 存在 e2e/.auth/ (不进 git).
 */

import { test as setup } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { E2E_USER, ensureE2eUser } from "./helpers";

const COOKIE = "authjs.session-token";

setup("sign in as the e2e user", async ({ context, request }) => {
  process.loadEnvFile(".env.local");
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is missing from apps/web/.env.local");
  await ensureE2eUser(request);

  const value = await encode({
    token: { uid: E2E_USER.id, name: E2E_USER.name, email: E2E_USER.email, sub: E2E_USER.id },
    secret,
    // Auth.js 用 cookie 名当加密的 salt, 两边要一致
    salt: COOKIE,
  });
  await context.addCookies([
    { name: COOKIE, value, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
  await context.storageState({ path: "e2e/.auth/user.json" });
});
