import { describe, expect, it, vi } from "vitest";
import { createKeyedStore } from "./keyed-store";

describe("按 id 存的共用数据", () => {
  it("同一个 id 的请求还在跑时, 再要一次共用这一次", async () => {
    const store = createKeyedStore<number>();
    const fetch = vi.fn(() => Promise.resolve(1));
    await Promise.all([store.load("a", fetch), store.load("a", fetch)]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(store.get("a")).toEqual({ value: 1, error: false });
  });

  it("再取失败: 留着上一次的数据, 只标出错", async () => {
    const store = createKeyedStore<number>();
    await store.load("a", () => Promise.resolve(7));
    await store.load("a", () => Promise.reject(new Error("offline")));
    expect(store.get("a")).toEqual({ value: 7, error: true });
  });

  it("不同 id 各存各的", async () => {
    const store = createKeyedStore<string>();
    await store.load("a", () => Promise.resolve("A"));
    await store.load("b", () => Promise.reject(new Error("x")));
    expect(store.get("a")).toEqual({ value: "A", error: false });
    expect(store.get("b")).toEqual({ value: null, error: true });
  });
});
