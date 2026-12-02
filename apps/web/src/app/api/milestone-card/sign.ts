import { createHmac, timingSafeEqual } from "node:crypto";

/** 开发环境的签名 (和后端 services/api/app/core/config.py 的 DEV_SHARE_CARD_SECRET 同一个值); 线上配 SHARE_CARD_SECRET */
const DEV_SECRET = "askfolio-dev-share-card";

function secret(): string | null {
  if (process.env.SHARE_CARD_SECRET) return process.env.SHARE_CARD_SECRET;
  return process.env.NODE_ENV === "development" ? DEV_SECRET : null;
}

/**
 * 分享卡网址上的数字是后端签过名的 (services/api/app/modules/learn/services/milestones.py 的 share_url):
 * 除了 sig 以外的参数按名字排好序, 拼成 a=1&b=2, 用 HMAC-SHA256 签, 取前 32 位十六进制.
 * 参数的值只有数字、小写字母和「-」, 拼的时候不用转义 (和后端的 urlencode 结果一样).
 */
export function verified(params: URLSearchParams): boolean {
  const key = secret();
  const sig = params.get("sig");
  if (!key || !sig) return false;
  const signed = [...params.entries()]
    .filter(([k]) => k !== "sig")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const expected = createHmac("sha256", key).update(signed).digest("hex").slice(0, 32);
  return sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
