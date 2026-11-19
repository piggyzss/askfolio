/**
 * 浏览器 → Next.js 的头像图片入口 (自己上传的头像): 浏览器不直接调 FastAPI, 由这里转一手.
 * 地址带着 ?v=版本号 (见 lib/auth/avatar.ts): 换了头像地址就变, 同一个地址可以放心缓存.
 */

import { getAvatarImage } from "@/lib/api/client";
import { isApiError } from "@askfolio/core/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const upstream = await getAvatarImage(request.signal);
    const headers = new Headers();
    for (const name of ["content-type", "cache-control", "content-length"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    headers.set("x-content-type-options", "nosniff");
    return new Response(upstream.body, { headers });
  } catch (e) {
    if (isApiError(e)) return Response.json({ ...e.body, data: null }, { status: e.status });
    throw e;
  }
}
