/**
 * 桌面端登录的交接 (设计见 docs/ideas/platform/multi-platform.md "登录"):
 * GitHub / Google 在系统浏览器里登录, 登录完把 "这是哪个用户" 交回桌面 App 的窗口.
 *
 *   桌面 App   生成随机的 code_verifier 留在本机, 算出 code_challenge = sha256(verifier)
 *              → 系统浏览器打开 /desktop/sign-in?provider&port&state&code_challenge
 *   浏览器      GitHub / Google 授权 → /desktop/handoff: 已登录, 问后端要一个一次性登录码 (和 code_challenge 绑定)
 *              → 跳回 http://127.0.0.1:端口/callback?code&state (桌面 App 临时开的端口)
 *   桌面窗口    打开 /desktop/exchange?code&verifier: 网页服务端拿码 + verifier 去后端兑换出用户
 *              (POST /auth/app-codes/redeem), 用 "desktop" 登录方式写网页会话
 *
 * 和手机 App 是同一套一次性登录码 (2026-11-23 统一; 以前桌面端用网页自己签的凭证, 60 秒内能重复用):
 * 码只能用一次, 而且要配上桌面 App 自己留着的 verifier, 被截走了也没用.
 * 区别只在最后一步: 手机 App 拿码换后端的令牌; 桌面窗口里跑的就是网页, 拿码换网页的会话.
 */

export { isCodeChallenge } from "./mobile";

/**
 * 桌面 App 开的回环端口和它生成的 state 合不合规矩. 只允许跳回本机 127.0.0.1 的这个端口:
 * 登录码不会被送到别的网站 (否则 /desktop/handoff 就成了一个能把登录码发给任何地址的跳板)
 */
export function loopbackCallback(port: string | null, state: string | null): string | null {
  const n = Number(port);
  if (!Number.isInteger(n) || n < 1024 || n > 65535) return null;
  if (!state || !/^[A-Za-z0-9_-]{16,128}$/.test(state)) return null;
  return `http://127.0.0.1:${n}/callback`;
}
