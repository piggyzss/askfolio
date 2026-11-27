import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startPolling } from "./use-polling";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("startPolling", () => {
  it("waits ms before the first call, then repeats every ms", async () => {
    const fn = vi.fn();
    const stop = startPolling(fn, 1000);
    await vi.advanceTimersByTimeAsync(999);
    expect(fn).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(fn).toHaveBeenCalledTimes(3);
    stop();
  });

  it("uses firstDelay for the first call only", async () => {
    const fn = vi.fn();
    const stop = startPolling(fn, 1000, { firstDelay: 400 });
    await vi.advanceTimersByTimeAsync(400);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fn).toHaveBeenCalledTimes(2);
    stop();
  });

  it("does not overlap: the next wait starts after the previous call finishes", async () => {
    let calls = 0;
    const fn = vi.fn(() => {
      calls++;
      return new Promise<void>((resolve) => setTimeout(resolve, 5000)); // 一次请求要 5 秒
    });
    const stop = startPolling(fn, 1000);
    await vi.advanceTimersByTimeAsync(1000 + 5000 + 999);
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toBe(2);
    stop();
  });

  it("stops after stop(), and tells the in-flight call through its signal", async () => {
    let seen: AbortSignal | null = null;
    const fn = vi.fn((signal: AbortSignal) => {
      seen = signal;
      return new Promise<void>((resolve) => setTimeout(resolve, 500));
    });
    const stop = startPolling(fn, 1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fn).toHaveBeenCalledTimes(1);
    stop();
    expect(seen!.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("keeps polling after a call throws", async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValue(undefined);
    const stop = startPolling(fn, 1000);
    await vi.advanceTimersByTimeAsync(2000);
    expect(fn).toHaveBeenCalledTimes(2);
    stop();
  });
});
