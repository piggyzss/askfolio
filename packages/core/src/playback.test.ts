import { describe, expect, it } from "vitest";
import { playbackSpeed } from "./playback";

const base = { received: 200, backlog: 40, elapsed: 2, started: true, done: false };

describe("playbackSpeed", () => {
  it("开始前先缓冲: 字不够, 时间也没到, 不播", () => {
    expect(playbackSpeed({ ...base, received: 10, backlog: 10, elapsed: 0.1, started: false })).toBe(0);
  });

  it("缓冲够了 (24 个字) 就开始播", () => {
    expect(playbackSpeed({ ...base, received: 30, backlog: 30, elapsed: 0.1, started: false })).toBeGreaterThan(0);
  });

  it("没有积压就不播", () => {
    expect(playbackSpeed({ ...base, backlog: 0 })).toBe(0);
  });

  it("按平均来字速度播放: 正好落后 0.4 秒时就是平均速度", () => {
    // 平均 100 字/秒, 落后 40 字 = 0.4 秒
    expect(playbackSpeed(base)).toBeCloseTo(100);
  });

  it("一大段突然到了: 最多加快到 2 倍, 不会一下子倒出来", () => {
    expect(playbackSpeed({ ...base, backlog: 1000 })).toBeCloseTo(200);
  });

  it("快吐完了: 慢下来 (最少 0.5 倍), 而不是停住", () => {
    expect(playbackSpeed({ ...base, backlog: 2 })).toBeCloseTo(50);
  });

  it("平均速度有上下限: 第一块很大时不冲太快", () => {
    expect(playbackSpeed({ ...base, received: 2000, backlog: 100, elapsed: 0.3 })).toBeCloseTo(250);
  });

  it("流结束后争取 0.8 秒吐完, 但不超过 750 字/秒", () => {
    expect(playbackSpeed({ ...base, backlog: 400, done: true })).toBeCloseTo(500);
    expect(playbackSpeed({ ...base, backlog: 5000, done: true })).toBeCloseTo(750);
  });
});
