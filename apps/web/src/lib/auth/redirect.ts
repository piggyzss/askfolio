/**
 * 登录后跳回哪里: 全站唯一的 "开放重定向" 防线.
 *
 * 跳转目标来自地址栏 (callbackUrl) 或表单, 任何人都能改成外部网址 -
 * 不检查的话, 攻击者能借我们的域名做钓鱼链接 ("登录 askfolio" → 跳到假网站).
 *
 * 规则: 只接受站内路径 (/kb/1) 或同一个 host 的完整 URL (Auth.js 传的 callbackUrl 是完整 URL),
 * 统一转成路径返回; 其余一律回首页.
 *
 * 用 URL 解析而不是 startsWith("/") 判断: 浏览器会把 /\evil.com 当成 //evil.com (协议相对地址),
 * 字符串前缀检查拦不住, URL 解析会把它解析成外部 host, 从而被拒绝.
 */

import { routes } from "@/lib/routes";

const PLACEHOLDER_HOST = "placeholder.invalid";

export function safeRedirect(target: string | null | undefined, host: string | null): string {
  if (!target) return routes.home;
  try {
    const url = new URL(target, `http://${PLACEHOLDER_HOST}`);
    const sameSite = url.host === PLACEHOLDER_HOST || (host !== null && url.host === host);
    return sameSite ? `${url.pathname}${url.search}` : routes.home;
  } catch {
    return routes.home;
  }
}
