/**
 * 极简的 SSE 解析器: 把响应体的字节流变成一个个 { event, data } 对象.
 *
 * 为什么不用浏览器自带的 EventSource? 它只支持 GET, 不能带请求体,
 * 而提问要 POST 一段文字. 所以用 fetch 读流, 自己按 SSE 格式切分.
 *
 * 写法: 在响应体这根 "水管" 后面接两段转换水管 (pipeThrough), 每段只做一件事:
 *
 *   res.body ──► TextDecoderStream ──► SseParserStream ──► reader.read()
 *   (字节)       字节 → 文字           文字 → 事件          一次拿到一个完整事件
 *
 * 关键点: 网络传过来的 "块" 和 SSE 的 "事件" 不是一一对应的.
 * 一个块里可能有半个事件, 也可能有三个事件, 甚至半个汉字 (一个中文字符占 3 个字节).
 * 半个汉字由 TextDecoderStream 留到下一块再拼; 半个事件由 SseParserStream 用 buffer 攒着,
 * 只有遇到空行 (\n\n) 才算一个事件完整了.
 */

type SseEvent = { event: string; data: string };

/** 第二段水管: 进来的是任意切开的文字, 出去的是一个个完整的事件. */
class SseParserStream extends TransformStream<string, SseEvent> {
  constructor() {
    let buffer = "";
    super({
      // 每来一块文字调用一次. enqueue 一次, 下游 reader.read() 就拿到一个事件
      transform(chunk, controller) {
        buffer += chunk;
        let end: number;
        while ((end = buffer.indexOf("\n\n")) !== -1) {
          const parsed = parseBlock(buffer.slice(0, end));
          buffer = buffer.slice(end + 2);
          if (parsed) controller.enqueue(parsed);
        }
      },
      // 不写 flush: 流结束时 buffer 里剩下的是没有空行收尾的半个事件, 按规范丢弃
    });
  }
}

export async function* readSse(body: ReadableStream<BufferSource>): AsyncGenerator<SseEvent> {
  // TextDecoderStream 相当于 TextDecoder + { stream: true }, 流结束时的收尾也由它完成
  const reader = body.pipeThrough(new TextDecoderStream()).pipeThrough(new SseParserStream()).getReader();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return;
      yield value;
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
