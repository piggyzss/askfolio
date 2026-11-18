/**
 * 文档状态的指纹 (Route Handler): 知识库页有文档在处理时, 浏览器每 2 秒问一次这个小接口,
 * 只有指纹变了 (有文档处理完 / 失败 / 新上传) 才让整页重新渲染 (见 features/documents/components/auto-refresh.tsx).
 * 原来是每 2 秒整页 router.refresh(): 每次都重跑页面的全部接口, 再把整页的渲染结果传回来.
 */

import { listDocuments } from "@/lib/api/client";
import { isApiError } from "@askfolio/core/api";
import { statusKey } from "@/features/documents/utils/summary";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const docs = await listDocuments(id);
    return Response.json({ key: statusKey(docs.items) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (isApiError(e)) return Response.json({ ...e.body, data: null }, { status: e.status });
    throw e;
  }
}
