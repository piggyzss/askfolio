/** 网页登录页的二维码内容: askfolio://qr/<扫码登录会话 id> (网页那边见 apps/web/src/lib/auth/qr.ts 的 qrLink) */
export function qrIdOf(data: string): string | null {
  const m = /^askfolio:\/\/qr\/([A-Za-z0-9_-]{10,64})$/.exec(data.trim());
  return m ? m[1] : null;
}
