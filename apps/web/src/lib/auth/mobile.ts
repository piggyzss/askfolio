/**
 * 手机 App 的 GitHub / Google 登录交接 (设计见 docs/ideas/platform/multi-platform.md "手机端"):
 *
 *   App        生成随机的 code_verifier, 留在手机上; 算出 code_challenge = sha256(verifier)
 *              → 系统浏览器打开 /mobile/sign-in?provider=github&code_challenge=…&redirect_uri=askfolio://auth
 *   浏览器      GitHub 授权 (和网页登录一样, 整个 OAuth 在浏览器里走完)
 *              → /mobile/handoff: 已登录, 问后端要一个一次性登录码 (和 code_challenge 绑定)
 *              → 跳到 askfolio://auth?code=…   (系统把它交回 App)
 *   App        拿 code + code_verifier 去后端 POST /session/code 换令牌
 *
 * 和桌面端的区别: 桌面窗口里跑的就是网页, 交回的是网页的登录会话 (cookie);
 * 手机 App 不是网页, 交回的是后端的令牌, 所以登录码由后端发、后端收 (网页只是转手).
 *
 * redirect_uri 只认 App 自己的协议 askfolio://, 开发时多认 Expo Go 的 exp:// (见 appRedirect).
 * 不检查的话, /mobile/handoff 就成了一个 "把登录码发给任何网站" 的跳板.
 * 就算登录码被别的 App 截走 (别的 App 也能注册 askfolio://), 它没有 code_verifier, 换不出令牌.
 */

/** PKCE 的 S256 challenge: sha256 的 base64url, 固定 43 个字符 */
export function isCodeChallenge(value: string | null): value is string {
  return !!value && /^[A-Za-z0-9_-]{43}$/.test(value);
}

/**
 * App 给的回跳地址合不合规矩, 合规返回它, 否则 null.
 * askfolio://          打包好的 App (app.json 的 scheme)
 * exp:// (只在开发时)   Expo Go 里调试: 地址是 exp://电脑的局域网 IP:8081/--/auth
 */
export function appRedirect(uri: string | null, dev = process.env.NODE_ENV !== "production"): string | null {
  if (!uri) return null;
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return null;
  }
  const allowed = dev ? ["askfolio:", "exp:"] : ["askfolio:"];
  if (!allowed.includes(url.protocol)) return null;
  if (url.username || url.password) return null;
  return uri;
}
