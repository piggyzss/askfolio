/**
 * 扫码登录网页 (设计见 docs/ideas/account/app-unlock-qr-login.md, 后端流程见 services/api/app/modules/auth/services/qr.py):
 *
 *   网页服务端   生成 code_verifier (放进 httpOnly cookie, 浏览器里的脚本也读不到), 把它的哈希交给后端 → 二维码 id
 *   浏览器       画二维码 askfolio://qr/<id>, 每隔一两秒问一次状态
 *   手机 App     扫码 → 确认页 (显示「将在 Chrome · macOS 登录」) → 确认
 *   网页服务端   问到 approved + 一次性登录码 → 登录码 + cookie 里的 verifier 兑换出用户 → 用 "qr" 登录方式写会话
 *
 * 二维码别人看得到, 轮询拿到的登录码别人也可能拿到; 但兑换要 verifier, 它只在发起的这个浏览器的 cookie 里.
 * 这里是纯函数和常量, 服务端 (Server Action) 用; 有单元测试.
 */

import { createHash, randomBytes } from "node:crypto";

/** 存 verifier 的 cookie: "<二维码 id>.<verifier>", 比二维码 (2 分钟) 多活一会儿 */
export const QR_COOKIE = "askfolio-qr";
export const QR_COOKIE_MAX_AGE = 150;

/** 二维码里的内容: App 注册了 askfolio:// 这个地址, 用 iPhone 自带的相机扫也会打开 App 的确认页 */
export function qrLink(id: string): string {
  return `askfolio://qr/${id}`;
}

/** PKCE: 随机的 verifier 和它的 S256 哈希 (和桌面端、手机 App 同一种算法) */
export function newPkce(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url"); // 43 个字符
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

export function packCookie(id: string, verifier: string): string {
  return `${id}.${verifier}`;
}

/** cookie 里的 verifier, 只有二维码 id 对得上才给 (换过二维码的旧 cookie 不算) */
export function verifierFor(cookie: string | undefined, id: string): string | null {
  if (!cookie) return null;
  const dot = cookie.lastIndexOf(".");
  return dot > 0 && cookie.slice(0, dot) === id ? cookie.slice(dot + 1) : null;
}

const BROWSERS: [RegExp, string][] = [
  [/Askfolio/i, "Askfolio Desktop"], // 桌面 App 的窗口 (User-Agent 里带它的名字)
  [/Edg\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/Firefox\//, "Firefox"],
  [/Chrome\//, "Chrome"],
  [/Safari\//, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
  [/iPhone|iPad/, "iOS"],
  [/Android/, "Android"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Windows/, "Windows"],
  [/Linux/, "Linux"],
];

/**
 * 给 App 的确认页看的设备描述: "Chrome · macOS". 只看大类, 不要版本号 (用户只需要认出「是不是我这台」).
 * 认不出的部分省掉; 都认不出是 "Web browser".
 */
export function deviceLabel(userAgent: string | null): string {
  const ua = userAgent ?? "";
  const browser = BROWSERS.find(([re]) => re.test(ua))?.[1];
  const system = SYSTEMS.find(([re]) => re.test(ua))?.[1];
  return [browser, system].filter(Boolean).join(" · ") || "Web browser";
}
