/**
 * 极简的 SSE 解析器：把响应体的字节流变成一个个 { event, data } 对象。
 *
 * 为什么不用浏览器自带的 EventSource？它只支持 GET、不能带请求体，
 * 而提问要 POST 一段文字。所以用 fetch 读流，自己按 SSE 格式切分。
 *
 * 关键点：网络传过来的「块」和 SSE 的「事件」不是一一对应的。
 * 一个块里可能有半个事件，也可能有三个事件，所以要用 buffer 攒着，
 * 只有遇到空行（\n\n）才算一个事件完整了。
 */

type SseEvent = { event: string; data: string };

export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<SseEvent> {
  const reader = body.getReader();
  // stream: true —— 一个中文字符占 3 个字节，可能被切在两个块之间；
  // 这个选项让解码器把半个字符留到下一块再拼，不会解出乱码
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.indexOf("\n\n")) !== -1) {
        const parsed = parseBlock(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
        if (parsed) yield parsed;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

function parseBlock(block: string): SseEvent | null {
  let event = "message";
  const data: string[] = [];
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
  }
  return data.length ? { event, data: data.join("\n") } : null;
}
