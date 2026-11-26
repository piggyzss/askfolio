/**
 * 浏览器 → Next.js 的问答入口 (Route Handler).
 *
 * 为什么这里不用 Server Action?
 * Server Action 的返回值要等函数执行完, 整体序列化后才发给浏览器, 没法一边生成一边推.
 * Route Handler 返回的是标准的 Response, body 可以是一个 ReadableStream - 天然支持流式.
 *
 * 这一跳只做 "转发": 把 FastAPI 的 SSE 流原样交给浏览器, 不解析, 不攒数据.
 * 认证头 (X-User-Id, X-Internal-Key) 在 lib/api.ts 里加, 浏览器永远看不到.
 */

import { askStream } from "@/lib/api/client";
import { ApiError, ErrorCode, isApiError } from "@askfolio/core/api";

// 每次请求都要真的执行, 不能被 Next.js 当成静态路由缓存
export const dynamic = "force-dynamic";
// Vercel 上函数的最长运行时间 (秒). 一个回答通常十几秒, 留足余量
export const maxDuration = 60;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { question?: unknown; conversationId?: unknown } | null;
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  // 多轮对话的会话 id: 格式由后端校验, 这里只认字符串
  const conversationId = typeof body?.conversationId === "string" ? body.conversationId : undefined;

  try {
    if (!question) throw ApiError.of(ErrorCode.VALIDATION_FAILED, "question is empty");
    // request.signal: 浏览器断开时自动 abort, 一路传到 FastAPI 和 Anthropic
    const stream = await askStream(id, question, request.signal, conversationId);
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        // no-transform: 禁止中间层 (CDN, 压缩) 改写响应体, 压缩会把小块攒成大块
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (e) {
    // 错误和后端同一种格式透传, 浏览器按错误码显示提示
    if (isApiError(e)) return Response.json({ ...e.body, data: null }, { status: e.status });
    throw e;
  }
}
