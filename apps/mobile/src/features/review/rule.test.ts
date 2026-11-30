import { describe, expect, it } from "vitest";
import { EMPTY_REVIEW_STATE, onRoundFinished, parseReviewState } from "./rule";

describe("onRoundFinished", () => {
  it("asks on a perfect round, even the first one", () => {
    expect(onRoundFinished(EMPTY_REVIEW_STATE, true, "1.0.1")).toEqual({ state: { rounds: 1, askedVersion: "1.0.1" }, ask: true });
  });

  it("asks on the third finished round", () => {
    let s = EMPTY_REVIEW_STATE;
    const asks: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      const r = onRoundFinished(s, false, "1.0.1");
      asks.push(r.ask);
      s = r.state;
    }
    expect(asks).toEqual([false, false, true, false]);
  });

  it("asks at most once per version, again after an update", () => {
    const first = onRoundFinished(EMPTY_REVIEW_STATE, true, "1.0.1");
    expect(onRoundFinished(first.state, true, "1.0.1").ask).toBe(false);
    expect(onRoundFinished(first.state, true, "1.0.2").ask).toBe(true);
    // 新版本里没全对: 累计轮数够了也会问
    expect(onRoundFinished({ rounds: 5, askedVersion: "1.0.1" }, false, "1.0.2").ask).toBe(true);
  });
});

describe("parseReviewState", () => {
  it("falls back to empty on missing or broken data", () => {
    expect(parseReviewState(null)).toEqual(EMPTY_REVIEW_STATE);
    expect(parseReviewState("{oops")).toEqual(EMPTY_REVIEW_STATE);
    expect(parseReviewState('{"rounds":-2,"askedVersion":3}')).toEqual(EMPTY_REVIEW_STATE);
  });

  it("reads a saved state", () => {
    expect(parseReviewState('{"rounds":4,"askedVersion":"1.0.1"}')).toEqual({ rounds: 4, askedVersion: "1.0.1" });
  });
});
