import { describe, expect, it } from "vitest";
import { createSseParser, readAskEvent, stopNote } from "./sse";

describe("createSseParser", () => {
  it("一块里有好几个事件", () => {
    const push = createSseParser();
    expect(push('event: delta\ndata: {"text":"a"}\n\nevent: delta\ndata: {"text":"b"}\n\n')).toEqual([
      { event: "delta", data: '{"text":"a"}' },
      { event: "delta", data: '{"text":"b"}' },
    ]);
  });

  it("半个事件留到下一块再拼", () => {
    const push = createSseParser();
    expect(push("event: done\ndata: {")).toEqual([]);
    expect(push('"stop_reason":"end_turn"}\n\n')).toEqual([{ event: "done", data: '{"stop_reason":"end_turn"}' }]);
  });

  it("没有 data 的块丢掉; 没写 event 的叫 message", () => {
    const push = createSseParser();
    expect(push(": ping\n\ndata: x\n\n")).toEqual([{ event: "message", data: "x" }]);
  });
});

describe("readAskEvent", () => {
  it("turns each event into one action; bad JSON is unreadable; unknown events are ignored", () => {
    expect(readAskEvent({ event: "delta", data: '{"text":"hi"}' })).toEqual({ kind: "delta", text: "hi" });
    expect(readAskEvent({ event: "done", data: '{"stop_reason":"max_tokens"}' })).toEqual({ kind: "done", stopReason: "max_tokens" });
    expect(readAskEvent({ event: "sources", data: "{}" })).toEqual({ kind: "sources", items: [], query: null });
    // 多轮对话里追问被改写过: 带上检索用的独立问题
    expect(readAskEvent({ event: "sources", data: '{"items": [], "query": "default retries"}' })).toEqual({
      kind: "sources",
      items: [],
      query: "default retries",
    });
    expect(readAskEvent({ event: "delta", data: "{bad" })).toEqual({ kind: "unreadable" });
    expect(readAskEvent({ event: "ping", data: "{}" })).toBeNull();
    // 「查找过程」的一步 (智能体式检索): 原样交给调用方, 文案由界面按 kind / tool 选
    const step = { kind: "tool", tool: "search", target: "refund", passages: 2, docs: 1, sections: null, text: "", error: false };
    expect(readAskEvent({ event: "step", data: JSON.stringify(step) })).toEqual({ kind: "step", step });
    expect(stopNote("refusal", { cutOff: "cut", refused: "no" })).toBe("no");
    expect(stopNote("end_turn", { cutOff: "cut", refused: "no" })).toBeNull();
  });
});
