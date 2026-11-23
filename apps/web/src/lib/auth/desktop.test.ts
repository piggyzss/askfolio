import { describe, expect, it } from "vitest";
import { loopbackCallback } from "./desktop";

describe("跳回桌面 App 的地址", () => {
  it("只允许本机 127.0.0.1 的普通端口, state 要够长", () => {
    expect(loopbackCallback("51234", "a".repeat(32))).toBe("http://127.0.0.1:51234/callback");
    expect(loopbackCallback("80", "a".repeat(32))).toBeNull();
    expect(loopbackCallback("51234.5", "a".repeat(32))).toBeNull();
    expect(loopbackCallback("51234", "short")).toBeNull();
    expect(loopbackCallback("51234", "a".repeat(32) + "/../x")).toBeNull();
    expect(loopbackCallback(null, null)).toBeNull();
  });
});
