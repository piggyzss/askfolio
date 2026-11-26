/**
 * SSE 解析: 把一块块到达的文字切成一个个 { event, data } 事件. 网页 (apps/web/src/lib/sse.ts 把它包成 TransformStream)
 * 和手机 App (features/ask/use-ask.ts 直接喂) 共用 (换行是 \n 还是 \r\n 都认).
 *
 * 不用 TransformStream / TextDecoderStream 写在这里: React Native 的 Hermes 里不一定有, 所以是一个纯函数,
 * 自己攒 buffer, 遇到空行 (\n\n) 才算一个事件完整.
 * 网络传过来的块和事件不是一一对应的: 一块里可能有半个事件, 也可能有好几个.
 */

import type { AnswerSource } from "./api";

export type SseEvent = { event: string; data: string };

export function createSseParser() {
  let buffer = "";
  /** 喂进一块文字, 返回这次拼出来的完整事件 (可能 0 个, 也可能好几个). 流结束时剩下的半个事件按规范丢弃 */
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

/**
 * 提问的流里的一个事件, 读成调用方要做的一件事 (两端的提问状态机都按它分支):
 *   step     「查找过程」的一步 (复杂问题才有, 在 sources 之前)
 *   sources  这次回答能引用的来源 (回答前的最后一个准备事件; 回答里的 [n] 对应其中的 n);
 *            多轮对话里追问被改写过时还带 query (检索用的独立问题)
 *   delta    又写出来一段字
 *   done     写完了; stopReason 不是正常结束时 (max_tokens 被截断 / refusal 拒答) 要告诉用户
 *   error    流开始以后出的错 (body 是后端的错误体)
 *   unreadable  data 不是 JSON (被截断, 代理改坏了): 后面的也不可信了, 调用方应该断开
 * 不认识的事件返回 null, 忽略.
 */
/**
 * 「查找过程」的一步 (只有复杂问题交给智能体时才有, 在 sources 之前; 后端 app/modules/ask/agent/graph.py 的 Step).
 *   plan 计划 / tool 调了一个工具 / check 停之前的自查 / limit 查到了上限
 * tool 的对象 (target) 是搜索的词 / 文档名 / 章节名; passages, docs, sections 是工具的结果.
 */
export type AskStep = {
  kind: "plan" | "tool" | "check" | "limit";
  tool: "search" | "list_documents" | "get_outline" | "read_section" | "list_topics" | "concept_relations" | null;
  target: string;
  passages: number | null;
  docs: number | null;
  sections: number | null;
  text: string;
  error: boolean;
};

export type AskEvent =
  | { kind: "step"; step: AskStep }
  | { kind: "sources"; items: AnswerSource[]; query: string | null }
  | { kind: "delta"; text: string }
  | { kind: "done"; stopReason: string | null }
  | { kind: "error"; body: unknown }
  | { kind: "unreadable" };

export function readAskEvent({ event, data }: SseEvent): AskEvent | null {
  let payload: { text?: string; stop_reason?: string; items?: AnswerSource[]; query?: string };
  try {
    payload = JSON.parse(data);
  } catch {
    return { kind: "unreadable" };
  }
  if (event === "step") return { kind: "step", step: payload as unknown as AskStep };
  if (event === "sources") return { kind: "sources", items: payload.items ?? [], query: payload.query ?? null };
  if (event === "delta") return { kind: "delta", text: payload.text ?? "" };
  if (event === "done") return { kind: "done", stopReason: payload.stop_reason ?? null };
  if (event === "error") return { kind: "error", body: payload };
  return null;
}

/** done 事件的 stop_reason: 除了正常结束, 另外两种要给用户一句话 */
export function stopNote(stopReason: string | null, t: { cutOff: string; refused: string }): string | null {
  return stopReason === "max_tokens" ? t.cutOff : stopReason === "refusal" ? t.refused : null;
}
