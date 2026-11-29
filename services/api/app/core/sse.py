"""Server-Sent Events (SSE) 的两个小工具: 问答 (ask/router.py) 和学习一轮的准备进度 (learn/rounds/router.py) 共用.

SSE 是一个普通的 HTTP 响应, 响应体是一行行文本, 每个事件:

    event: progress
    data: {"stage": "deciding"}

    (空行表示一个事件结束)

以冒号开头的行是注释 (": ping"), 浏览器和我们的解析器 (packages/core/src/sse.ts) 都会跳过:
长时间没有事件时发一行, 免得代理把 "看起来没动静" 的连接断掉.
"""

import json

from fastapi.responses import StreamingResponse

PING = ": ping\n\n"

STREAM_HEADERS = {
    # no-transform: 禁止中间层 (CDN, 压缩) 改写响应体, 压缩会把小块攒成大块
    "Cache-Control": "no-cache, no-transform",
    # 告诉 nginx 一类的反向代理不要攒着数据再发, 否则 "流式" 会变成一次性到达
    "X-Accel-Buffering": "no",
}


class EventStreamResponse(StreamingResponse):
    """只为了让 OpenAPI 里 200 的 content-type 写成 text/event-stream."""

    media_type = "text/event-stream"


def sse(event: str, data: object) -> str:
    # ensure_ascii=False: 中文按原样发送, 不转成 \uXXXX
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"
