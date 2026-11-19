/**
 * 后端的头像 (两种: 第三方的图片地址 / 自己上传的) → 存进登录会话、交给 <Avatar> 的一个字符串:
 *   url     原样的图片地址 (GitHub / Google 的 CDN)
 *   upload  "/api/me/avatar?v=3"   自己上传的图片, 由 app/api/me/avatar 转给浏览器; 换一次版本号加一
 *   没有    null                   <Avatar> 画默认头像
 * 用一个字符串而不是对象: Auth.js 的会话里头像就是一个字符串 (picture), 不用改它的结构.
 */

import type { components } from "@askfolio/core/api";

type Avatar = components["schemas"]["Avatar"];

export function avatarSrc(avatar: Avatar | null | undefined): string | null {
  if (!avatar) return null;
  if (avatar.kind === "url") return avatar.url ?? null;
  return `/api/me/avatar?v=${avatar.version ?? 0}`;
}
