import "server-only";
import { headers } from "next/headers";

/**
 * 浏览器的 IP (在 Server Action 里用): 后端按 IP 限制发短信的次数, 要知道真正发请求的是谁 ——
 * 不转过去的话, 后端看到的都是 Vercel 服务器的 IP, 所有网页用户会共用同一道 IP 限制.
 *
 * 这段代码跑在 Vercel 上, Vercel 会覆盖客户端自己填的 x-forwarded-for (防伪造); x-vercel-forwarded-for 是同一个值,
 * 但以后在 Vercel 前面再加一层代理也不会被改, 优先用它. 本地开发没有这两个头: 返回 null, 后端就只按号码和全平台限.
 */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const forwarded = h.get("x-vercel-forwarded-for") ?? h.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}
