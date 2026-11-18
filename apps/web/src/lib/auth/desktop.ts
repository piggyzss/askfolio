/**
 * 桌面端登录的交接 (设计见 docs/ideas/multi-platform.md "登录"):
 * GitHub / Google 在系统浏览器里登录, 登录完把 "这是哪个用户" 交回桌面 App 的窗口.
 *
 *   系统浏览器 (已登录) ── /desktop/handoff ──► 签一个一次性凭证 (60 秒有效)
 *                      ── 跳到 http://127.0.0.1:端口/callback?code=… (桌面 App 临时开的端口)
 *   桌面窗口           ── /desktop/exchange?code=… ──► 校验凭证, 用 "desktop" 登录方式签发会话
 *
 * 凭证 = base64url(用户信息 + 过期时间) + "." + base64url(HMAC-SHA256 签名), 用 AUTH_SECRET 签.
 * 不存数据库: 签名保证不能伪造, 过期时间限制被截获后能用多久 (只在本机的回环地址上传一次).
 *
 * 用 Web Crypto (crypto.subtle), 不用 node:crypto: Auth.js 的配置也会被打包进 middleware (Edge 运行环境).
 */

export type HandoffUser = { id: string; name: string | null; image: string | null; phoneLast4: string | null };

/** 凭证多久过期: 浏览器跳回本机, 桌面窗口打开 exchange, 正常一两秒就完成 */
export const HANDOFF_TTL_SECONDS = 60;

type Payload = { user: HandoffUser; exp: number };

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function secretOrThrow(secret = process.env.AUTH_SECRET): string {
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return secret;
}

/** 给已经登录的用户签一个交接凭证. now 是秒 (测试里可以传) */
export async function createHandoffCode(user: HandoffUser, now = Date.now() / 1000, secret?: string): Promise<string> {
  const body = base64url(encoder.encode(JSON.stringify({ user, exp: Math.floor(now) + HANDOFF_TTL_SECONDS } satisfies Payload)));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await key(secretOrThrow(secret)), encoder.encode(body)));
  return `${body}.${base64url(signature)}`;
}

/** 校验凭证: 签名对、没过期才返回用户; 否则 null (不说是哪种错: 对调用方都一样, 重新登录) */
export async function readHandoffCode(code: string, now = Date.now() / 1000, secret?: string): Promise<HandoffUser | null> {
  const [body, signature, extra] = code.split(".");
  if (!body || !signature || extra !== undefined) return null;
  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await key(secretOrThrow(secret)),
      fromBase64url(signature),
      encoder.encode(body),
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64url(body))) as Payload;
    return payload.exp > now ? payload.user : null;
  } catch {
    return null; // 不是合法的 base64 / JSON
  }
}

/**
 * 桌面 App 开的回环端口和它生成的 state 合不合规矩. 只允许跳回本机 127.0.0.1 的这个端口:
 * 凭证不会被送到别的网站 (否则 /desktop/handoff 就成了一个能把凭证发给任何地址的跳板)
 */
export function loopbackCallback(port: string | null, state: string | null): string | null {
  const n = Number(port);
  if (!Number.isInteger(n) || n < 1024 || n > 65535) return null;
  if (!state || !/^[A-Za-z0-9_-]{16,128}$/.test(state)) return null;
  return `http://127.0.0.1:${n}/callback`;
}
