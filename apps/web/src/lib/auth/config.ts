/**
 * 登录 (Auth.js v5): GitHub, Google (OAuth) 和手机号验证码三种登录.
 *
 * 整体思路: 认证只发生在 Next.js 这一层.
 *   浏览器 ──登录──► Next.js (Auth.js 管 OAuth 跳转, 签发会话 cookie)
 *   Next.js ──X-User-Id + X-Internal-Key──► FastAPI (只信任 Next.js, 见 services/api/app/deps.py)
 * 所以 FastAPI 一行都不用改: 它本来就按 X-User-Id 做数据隔离, 以前这个值是写死的 demo-user,
 * 现在换成真实登录用户的 id.
 *
 * 几个关键决定:
 * 1. 会话用 JWT (加密后存在 httpOnly cookie 里). 用户 id 在登录那一刻问后端要
 *    (lib/auth/backend.ts → FastAPI /auth/*): 后端的 users / accounts 集合记着
 *    "哪个 GitHub 账号 / 哪个手机号是哪个用户", 找不到就新建.
 *    GitHub / Google 老用户的 id 还是 "github:12345" 这种 (以前在这里直接拼的), 数据不用迁移;
 *    手机号用户的 id 是随机的 "u_..." (不能把手机号拼进到处出现的 id).
 * 2. 同一个人用 GitHub, Google, 手机号分别登录, 算不同的账号, 不按邮箱合并.
 *    按邮箱合并有被冒用的风险 (如果某个平台允许未验证的邮箱), Auth.js 默认也不合并.
 *    以后做 "账号绑定" 是在后端的 accounts 集合里多挂一条, 这里不用改.
 * 3. 不用 Auth.js 的数据库适配器: 用户存在后端, 由 FastAPI 管; Next.js 只负责登录流程和会话.
 * 4. 手机号登录用 Credentials (自定义登录方式): Auth.js 没有现成的短信登录.
 *    验证码的发送和核对都在后端 (阿里云短信认证), 这里只把用户填的号码和验证码转过去.
 * 5. 桌面端 (Electron) 的 GitHub / Google 在系统浏览器里登录, 再用一次性凭证交回桌面窗口:
 *    窗口里用 "desktop" 这个 Credentials 登录方式校验凭证、签发会话 (见 desktop.ts, app/desktop/).
 * 7. 绑定 GitHub / Google (设置页「登录方式」): 已经登录时再走一次授权. 授权回来时如果有签过名的绑定 cookie (bind.ts),
 *    不换人: 把这个第三方账号挂到原来的用户名下, 会话仍是原来的人.
 * 6. 扫码登录 ("qr"): 手机 App 扫网页上的二维码确认后, 网页拿到同一种一次性登录码, 兑换方式和桌面端一样 (见 qr.ts).
 */

import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import { cookies } from "next/headers";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import { ApiError, ErrorCode } from "@askfolio/core/api";
import { routes } from "@/lib/routes";
import { bindOAuthAccount, getSignedInUser, redeemAppSignInCode, resolveOAuthUser, verifyPhoneCode } from "./backend";
import { BIND_COOKIE, BIND_RESULT_COOKIE, type BindResult, readBind } from "./bind";
import { avatarSrc } from "./avatar";

declare module "next-auth" {
  interface Session {
    // phoneLast4: 手机号用户没有名字, 界面显示 "用户 8000" (尾号). 其他用户是 null
    user: { id: string; phoneLast4: string | null } & DefaultSession["user"];
  }
  interface User {
    phoneLast4?: string | null;
  }
}

/** 手机号登录失败: code 是后端的错误码 (验证码不对 / 试太多次 / 服务不可用), 登录表单按它显示文案. */
export class PhoneSignInError extends CredentialsSignin {
  constructor(errorCode: number) {
    super();
    this.code = String(errorCode);
  }
}

// 一次性登录码 + verifier 去后端兑换出用户. 码不对 / 用过了: 登录失败. 两个地方用:
//   desktop  桌面 App 交回桌面窗口的 (流程见 desktop.ts)
//   qr       扫码登录: App 确认后网页拿到的 (流程见 qr.ts)
const codeSignIn = (id: "desktop" | "qr") =>
  Credentials({
    id,
    credentials: { code: {}, verifier: {} },
    async authorize(input) {
      try {
        const user = await redeemAppSignInCode(String(input.code ?? ""), String(input.verifier ?? ""));
        return { id: user.id, name: user.name, image: avatarSrc(user.avatar), phoneLast4: user.phone_last4 };
      } catch (e) {
        if (e instanceof ApiError) return null;
        throw e;
      }
    },
  });

const phone = Credentials({
  id: "phone",
  credentials: { phone: {}, code: {} },
  async authorize(input) {
    try {
      const user = await verifyPhoneCode(String(input.phone ?? ""), String(input.code ?? ""));
      return { id: user.id, name: user.name, image: avatarSrc(user.avatar), phoneLast4: user.phone_last4 };
    } catch (e) {
      // 号码格式不对 (422) 也算 "验证码不对": 表单在发验证码那一步就已经检查过号码了
      if (e instanceof ApiError) {
        throw new PhoneSignInError(e.code === ErrorCode.VALIDATION_FAILED ? ErrorCode.PHONE_CODE_INVALID : e.code);
      }
      throw new PhoneSignInError(ErrorCode.PHONE_SIGN_IN_UNAVAILABLE);
    }
  },
});

export const { handlers, auth, signIn, signOut, unstable_update: updateSession } = NextAuth({
  // Client ID / Secret 按约定从环境变量读: AUTH_GITHUB_ID, AUTH_GITHUB_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET.
  // 会话加密密钥读 AUTH_SECRET. 代码里不出现任何密钥.
  providers: [GitHub, Google, phone, codeSignIn("desktop"), codeSignIn("qr")],
  pages: { signIn: routes.login() },
  callbacks: {
    // 只在登录那一刻有 account: 把用户 id 写进 token, 之后每次请求都从 token 里读 (不再问后端)
    async jwt({ token, account, user, trigger, session }) {
      // 改了昵称 / 头像 (设置页的 Server Action 调 updateSession): 会话里的名字和头像跟着换, 不用重新登录
      if (trigger === "update" && session?.user) {
        token.name = session.user.name ?? null;
        token.picture = session.user.image ?? null;
        return token;
      }
      if (account?.provider === "phone" || account?.provider === "desktop" || account?.provider === "qr") {
        token.uid = user.id; // authorize 里已经认好了 (问过后端 / 凭证里带着)
        token.phoneLast4 = user.phoneLast4 ?? null;
      } else if (account) {
        // 设置页发起的「绑定」: 不换人, 把这个第三方账号挂到原来的用户名下 (流程见 bind.ts)
        const bound = await bindIfRequested(account.provider, account.providerAccountId);
        if (bound) {
          token.uid = bound.id;
          token.name = bound.name;
          token.picture = avatarSrc(bound.avatar);
          token.phoneLast4 = bound.phone_last4;
          return token;
        }
        // GitHub / Google: 问后端这个第三方账号是哪个用户 (顺便存名字和头像; 不传邮箱).
        // 后端连不上就登录失败 (登录页显示 "登录失败, 请重试"), 不发一个没有对应用户的会话
        const resolved = await resolveOAuthUser({
          provider: account.provider as "github" | "google",
          provider_account_id: account.providerAccountId,
          name: user.name ?? null,
          image: user.image ?? null,
        });
        token.uid = resolved.id;
        // 用后端认定的名字和头像: 自己设过昵称 / 头像的, 不被 GitHub / Google 带来的覆盖
        token.name = resolved.name;
        token.picture = avatarSrc(resolved.avatar);
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.uid as string;
      session.user.phoneLast4 = (token.phoneLast4 as string | null | undefined) ?? null;
      return session;
    },
    // middleware 调用它决定请求能不能放行 (见 middleware.ts)
    authorized({ auth: session, request }) {
      const { pathname } = request.nextUrl;
      // 首页和登录页对所有人开放: 首页未登录时只展示介绍, 点 "创建" 才弹出登录
      if (pathname === routes.home || pathname === routes.login()) return true;
      // 隐私政策, 用户协议, 支持页: 没注册的人 (和 App Store 审核员) 也要能看
      if (pathname === routes.privacy || pathname === routes.terms || pathname === routes.support) return true;
      // 博客: 给搜索引擎和没注册的人看的文章
      if (pathname === routes.blog || pathname.startsWith(`${routes.blog}/`)) return true;
      // 文档站: 产品说明和 MCP 配置指南, 没注册的人也要能看
      if (pathname === routes.docs || pathname.startsWith(`${routes.docs}/`)) return true;
      // 桌面端登录的交接: 这几个地址自己判断登录状态 (发起登录时还没登录; 交接时要的是系统浏览器里的会话)
      if (pathname.startsWith("/desktop/")) return true;
      // 手机 App 的登录交接: 同上, 自己判断登录状态
      if (pathname.startsWith("/mobile/")) return true;
      // 里程碑分享卡图片: 链接会发给别人, 不用登录; 数字带签名, 自己验 (app/api/milestone-card/)
      if (pathname === "/api/milestone-card") return true;
      if (session?.user) return true;
      // 接口请求不能重定向到登录页 (fetch 拿到一个 HTML 页面没法处理), 直接回 401
      if (pathname.startsWith("/api/")) {
        return Response.json({ detail: "Sign in required." }, { status: 401 });
      }
      return false; // 页面请求: Auth.js 会重定向到 pages.signIn, 并带上 callbackUrl
    },
  },
});

/**
 * 授权回来时看一眼有没有绑定 cookie: 有而且对得上 (签名、没过期、是这一家) → 请后端挂上, 返回原来那个用户;
 * 没有 → null, 照常登录. 挂不上 (属于别的有数据的账号, 已经绑了一个) 也不换人, 把结果留给设置页显示.
 */
async function bindIfRequested(provider: string, providerAccountId: string) {
  const jar = await cookies();
  const uid = await readBind(jar.get(BIND_COOKIE)?.value, provider, Date.now(), process.env.AUTH_SECRET ?? "");
  if (!uid || (provider !== "github" && provider !== "google")) return null;
  jar.delete(BIND_COOKIE);
  let result: BindResult = "ok";
  try {
    await bindOAuthAccount(uid, { provider, provider_account_id: providerAccountId });
  } catch (e) {
    result =
      e instanceof ApiError && e.code === ErrorCode.SIGN_IN_METHOD_IN_USE
        ? "in_use"
        : e instanceof ApiError && e.code === ErrorCode.SIGN_IN_METHOD_EXISTS
          ? "exists"
          : "failed";
  }
  jar.set(BIND_RESULT_COOKIE, result, { path: "/", maxAge: 60, sameSite: "lax" });
  return getSignedInUser(uid);
}

