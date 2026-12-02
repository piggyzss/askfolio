import { describe, expect, it } from "vitest";
import { dailyShare, packSaving, starsChip, STAR_PACKS, spendable, untilRefill } from "./stars";

describe("stars", () => {
  const costs = { ask: 1, learn: 4, photo: 1 };
  it("counts all three books; the chip shows only when a round is out of reach", () => {
    expect(spendable({ daily_left: 2, rewarded: 3, bought: 2 })).toBe(7);
    expect(starsChip({ daily_left: 2, rewarded: 1, bought: 0, costs })).toEqual({ show: true, left: 3, out: false });
    expect(starsChip({ daily_left: 0, rewarded: 0, bought: 0, costs })).toEqual({ show: true, left: 0, out: true });
    expect(starsChip({ daily_left: 4, rewarded: 0, bought: 0, costs }).show).toBe(false);
  });

  it("daily share stays within 0–1", () => {
    expect(dailyShare({ daily_left: 5, daily_limit: 20 })).toBe(0.25);
    expect(dailyShare({ daily_left: 5, daily_limit: 0 })).toBe(0);
    expect(dailyShare({ daily_left: 30, daily_limit: 20 })).toBe(1);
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
