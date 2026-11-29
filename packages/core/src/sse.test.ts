import { describe, expect, it, vi } from "vitest";
import { type ErrorBody, ErrorCode, type LearnRound } from "./api";
import { ROUND_RECONNECT_MS, createSseParser, readAskEvent, stopNote, watchRound } from "./sse";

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

describe("watchRound", () => {
  const stream = (text: string) =>
    new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode(text));
        c.close();
      },
    });
  const round = (preparing: boolean) => ({ id: "r1", preparing }) as unknown as LearnRound;
  const roundEvent = (preparing: boolean) => `event: round\ndata: ${JSON.stringify(round(preparing))}\n\n`;

  it("reports each stage, then returns the prepared round", async () => {
    const stages: string[] = [];
    const got = await watchRound(
      async () => stream('event: progress\ndata: {"stage":"deciding"}\n\n: ping\n\n' + roundEvent(false)),
      (s) => stages.push(s),
      new AbortController().signal,
    );
    expect(stages).toEqual(["deciding"]);
    expect(got).toMatchObject({ id: "r1", preparing: false });
  });

  it("reconnects when a connection ends while still preparing", async () => {
    vi.useFakeTimers();
    let calls = 0;
    const done = watchRound(async () => stream(roundEvent(++calls < 2)), () => {}, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(ROUND_RECONNECT_MS);
    expect(await done).toMatchObject({ preparing: false });
    expect(calls).toBe(2);
    vi.useRealTimers();
  });

  it("gives up on an error that retrying will not fix", async () => {
    const error: ErrorBody = { code: ErrorCode.ROUND_NOT_FOUND, message: "round not found", retryable: false };
    expect(await watchRound(async () => error, () => {}, new AbortController().signal)).toBe(error);
  });
});
