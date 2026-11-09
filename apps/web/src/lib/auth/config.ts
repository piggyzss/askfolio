/**
 * 登录 (Auth.js v5): GitHub + Google 两种 OAuth 登录.
 *
 * 整体思路: 认证只发生在 Next.js 这一层.
 *   浏览器 ──登录──► Next.js (Auth.js 管 OAuth 跳转, 签发会话 cookie)
 *   Next.js ──X-User-Id + X-Internal-Key──► FastAPI (只信任 Next.js, 见 services/api/app/deps.py)
 * 所以 FastAPI 一行都不用改: 它本来就按 X-User-Id 做数据隔离, 以前这个值是写死的 demo-user,
 * 现在换成真实登录用户的 id.
 *
 * 几个关键决定:
 * 1. 会话用 JWT (加密后存在 httpOnly cookie 里), 不建用户表.
 *    用户 id = "provider:该平台的账号 id", 例如 "github:12345".
 *    它在该平台上永远不变 (不像邮箱, 用户名可以改), 所以可以安全地当作数据的 owner_id.
 * 2. 同一个人用 GitHub 和 Google 分别登录, 算两个账号, 不按邮箱合并.
 *    按邮箱合并有被冒用的风险 (如果某个平台允许未验证的邮箱), Auth.js 默认也不合并.
 * 3. 没有数据库适配器: 需要 "用户资料页" "账号绑定" 时, 再接 MongoDB 适配器建 users / accounts 集合.
 */

import NextAuth, { type DefaultSession } from "next-auth";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import { routes } from "@/lib/routes";

declare module "next-auth" {
  interface Session {
    user: { id: string } & DefaultSession["user"];
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Client ID / Secret 按约定从环境变量读: AUTH_GITHUB_ID, AUTH_GITHUB_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET.
  // 会话加密密钥读 AUTH_SECRET. 代码里不出现任何密钥.
  providers: [GitHub, Google],
  pages: { signIn: routes.login() },
  callbacks: {
    // 只在登录那一刻有 account: 把稳定的用户 id 写进 token, 之后每次请求都从 token 里读
    jwt({ token, account }) {
      if (account) token.uid = `${account.provider}:${account.providerAccountId}`;
      return token;
    },
    session({ session, token }) {
      session.user.id = token.uid as string;
      return session;
    },
    // middleware 调用它决定请求能不能放行 (见 middleware.ts)
    authorized({ auth: session, request }) {
      const { pathname } = request.nextUrl;
      // 首页和登录页对所有人开放: 首页未登录时只展示介绍, 点 "创建" 才弹出登录
      if (pathname === routes.home || pathname === routes.login()) return true;
      if (session?.user) return true;
      // 接口请求不能重定向到登录页 (fetch 拿到一个 HTML 页面没法处理), 直接回 401
      if (pathname.startsWith("/api/")) {
        return Response.json({ detail: "Sign in required." }, { status: 401 });
      }
      return false; // 页面请求: Auth.js 会重定向到 pages.signIn, 并带上 callbackUrl
    },
  },
});
