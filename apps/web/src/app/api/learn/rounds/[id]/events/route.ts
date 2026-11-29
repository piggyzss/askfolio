/**
 * 浏览器 → Next.js 的「等下一题准备好」入口 (Route Handler): 自适应的一轮交完答案后, 页面订阅它.
 *
 * 和提问的 api/kb/[id]/ask/route.ts 一样只做转发: 把 FastAPI 的 SSE 流原样交给浏览器 (几步进度 + 最后的状态).
 * 用 Route Handler 不用 Server Action: Server Action 要等函数执行完才整体返回, 没法一边推一边收.
 */

import { roundEventsStream } from "@/lib/api/client";
import { isApiError } from "@askfolio/core/api";

export const dynamic = "force-dynamic";
// 后端一次连接最多等 45 秒 (还没好就推当前状态, 页面重连), 留一些余量
export const maxDuration = 60;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    // request.signal: 页面离开时自动 abort, 一路传到 FastAPI
    const stream = await roundEventsStream(id, request.signal);
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (e) {
    if (isApiError(e)) return Response.json({ ...e.body, data: null }, { status: e.status });
    throw e;
  }
}
