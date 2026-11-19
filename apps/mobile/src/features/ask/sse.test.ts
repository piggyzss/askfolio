import { describe, expect, it } from "vitest";
import { createSseParser } from "./sse";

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
