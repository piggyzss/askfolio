/**
 * SSE 解析 (手机端): 把一块块到达的文字切成一个个 { event, data } 事件. 和网页的 apps/web/src/lib/sse.ts 同一个格式,
 * 但不用 TransformStream / TextDecoderStream (React Native 的 Hermes 里不一定有): 自己攒 buffer, 遇到空行 (\n\n) 才算一个事件完整.
 * 网络传过来的块和事件不是一一对应的: 一块里可能有半个事件, 也可能有好几个.
 */

export type SseEvent = { event: string; data: string };

export function createSseParser() {
  let buffer = "";
  /** 喂进一块文字, 返回这次拼出来的完整事件 (可能 0 个, 也可能好几个) */
  return function push(chunk: string): SseEvent[] {
    buffer += chunk.replace(/\r\n/g, "\n");
    const events: SseEvent[] = [];
    let end: number;
    while ((end = buffer.indexOf("\n\n")) !== -1) {
      const parsed = parseBlock(buffer.slice(0, end));
      buffer = buffer.slice(end + 2);
      if (parsed) events.push(parsed);
    }
    return events;
  };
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
