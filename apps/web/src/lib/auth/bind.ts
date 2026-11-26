/**
 * 绑定 GitHub / Google (设置页「登录方式」): 已经登录时再走一次授权, 把那个第三方账号挂到当前用户名下.
 *
 * 难点: Auth.js 授权回来时会发一个新会话, 默认就换成了那个第三方账号对应的用户.
 * 做法: 发起授权前 (设置页的 Server Action), 服务端写一个短期的 cookie「这个用户要绑 GitHub」;
 * 授权回来时 config.ts 的 jwt 回调看到它, 就请后端把这个 GitHub 账号挂到 cookie 里那个用户名下,
 * 会话仍然是原来的人. cookie 用一次就删.
 *
 * 为什么要签名: cookie 里写着「要挂到哪个用户名下」, 被改了就能把自己的 GitHub 挂到别人账号上.
 * httpOnly 已经让页面脚本改不了, 再用 AUTH_SECRET 签一次 (HMAC), 改过的一律不认.
 * 只有用户自己在设置页点「绑定」时才会写这个 cookie (Server Action 有同源检查), 别人发来的链接写不了.
 *
 * 用 Web Crypto (crypto.subtle) 而不是 node:crypto: config.ts 也会被打包进 middleware (Edge 环境).
 */

export const BIND_COOKIE = "askfolio-bind";
export const BIND_COOKIE_MAX_AGE = 300; // 5 分钟内要完成授权
// 授权回来以后的结果, 给设置页显示一句话 (页面读完就删; 不是秘密, 不用 httpOnly)
export const BIND_RESULT_COOKIE = "askfolio-bind-result";

export type BindProvider = "github" | "google";
export type BindResult = "ok" | "in_use" | "exists" | "failed";

type Payload = { uid: string; provider: BindProvider; exp: number };

async function hmac(text: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function packBind(uid: string, provider: BindProvider, now: number, secret: string): Promise<string> {
  const body = btoa(JSON.stringify({ uid, provider, exp: now + BIND_COOKIE_MAX_AGE * 1000 } satisfies Payload));
  return `${body}.${await hmac(body, secret)}`;
}

/** cookie 对得上签名、没过期、是这次授权的这一家, 才返回要挂到的用户 id */
export async function readBind(
  cookie: string | undefined,
  provider: string,
  now: number,
  secret: string,
): Promise<string | null> {
  if (!cookie) return null;
  const [body, sig] = cookie.split(".");
  if (!body || !sig || (await hmac(body, secret)) !== sig) return null;
  let payload: Payload;
  try {
    payload = JSON.parse(atob(body)) as Payload;
  } catch {
    return null;
  }
  return payload.provider === provider && payload.exp > now && payload.uid ? payload.uid : null;
}
