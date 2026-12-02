import { describe, expect, it } from "vitest";
import { isLow, packSaving, STAR_PACKS, spendable, untilRefill } from "./stars";

describe("stars", () => {
  it("counts both books and flags low balances", () => {
    expect(spendable({ daily_left: 2, rewarded: 3, bought: 2 })).toBe(7);
    expect(isLow({ daily_left: 2, rewarded: 1, bought: 0 })).toBe(true);
    expect(isLow({ daily_left: 0, rewarded: 0, bought: 0 })).toBe(false); // 用完了是另一种提示
    expect(isLow({ daily_left: 4, rewarded: 0, bought: 0 })).toBe(false);
  });

  it("counts down to the refill", () => {
    const now = new Date("2026-12-02T17:35:00Z");
    expect(untilRefill("2026-12-03T00:00:00Z", now)).toEqual({ hours: 6, minutes: 25 });
    expect(untilRefill("2026-12-01T00:00:00Z", now)).toEqual({ hours: 0, minutes: 0 });
  });

  it("bigger packs are cheaper per star", () => {
    expect(STAR_PACKS.map(packSaving)).toEqual([0, 14, 24]);
  });
});
