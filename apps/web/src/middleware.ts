/**
 * 每个请求在到达页面 / 接口之前先过这里: 没登录的页面请求跳到 /login, 接口请求回 401.
 * 放行规则写在 auth.ts 的 authorized 回调里.
 *
 * 这是第一道防线, 不是唯一一道: lib/api.ts 在调后端前还会再取一次会话,
 * 没有会话就不发请求 - 不能假设所有代码路径都经过了 middleware.
 */
export { auth as middleware } from "@/lib/auth/config";

export const config = {
  // 不拦截: Auth.js 自己的端点, Next.js 的构建产物, 以及 public/ 下所有带扩展名的静态文件
  // (背景图, 图标...) - 否则未登录用户连首页的背景图都会被重定向到登录页
  matcher: ["/((?!api/auth|_next/static|_next/image|.*\\.[a-zA-Z0-9]+$).*)"],
};
