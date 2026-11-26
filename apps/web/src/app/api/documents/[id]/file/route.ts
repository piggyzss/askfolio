/**
 * 浏览器 → Next.js 的原始文件入口 (PDF 查看器的 <iframe> 和「在新标签页打开」, Word 查看器 fetch 下来渲染).
 *
 * 浏览器不直接调 FastAPI (服务间密钥, 用户 id 都在 Next.js 服务端加), 所以文件由这里转一手:
 * 后端的响应体原样流给浏览器, 不读进内存. 权限由后端判断 (和查看文本同一条规则).
 *
 * 注意 Vercel 的响应体也有约 4.5 MB 的上限. 现在上传上限是 4 MB, 不会超;
 * 以后改成存储桶直传 (docs/ideas/engineering/upload-storage.md), 这里改成跳转到存储桶的临时下载地址.
 */

import { getDocumentFile } from "@/lib/api/client";
import { isApiError } from "@askfolio/core/api";

export const dynamic = "force-dynamic";

// 后端已经设好的这几个头原样带上: 类型按格式表定, 不让浏览器猜 (nosniff), 只许浏览器自己缓存
const PASS_THROUGH = ["content-type", "content-disposition", "x-content-type-options", "cache-control", "content-length"];

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const upstream = await getDocumentFile(id, request.signal);
    const headers = new Headers();
    for (const name of PASS_THROUGH) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { headers });
  } catch (e) {
    if (isApiError(e)) return Response.json({ ...e.body, data: null }, { status: e.status });
    throw e;
  }
}
