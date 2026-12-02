import { describe, expect, it } from "vitest";
import type { LlmSettings } from "./api";
import { freeLeft, freeLeftShare, quotaSummary } from "./quota";

const free = { available: true, limit: 6, used: 2, model: "m", resets_at: "2026-11-24T00:00:00Z" };
const settings = (over: Partial<LlmSettings>) => ({ credential: null, prefer_own_key: false, free_turns: free, ...over }) as unknown as LlmSettings;
const cred = { provider: "anthropic", model: "claude", key_last4: "abcd", updated_at: "" };

describe("quotaSummary (same order as the backend's acquire)", () => {
  it("free answers first; own key when preferred or when free answers are off", () => {
    expect(quotaSummary(settings({}))).toMatchObject({ kind: "free", left: 4, limit: 6 });
    expect(quotaSummary(settings({ credential: cred, prefer_own_key: true } as never))).toEqual({ kind: "own", model: "claude" });
    expect(quotaSummary(settings({ credential: cred, free_turns: { ...free, available: false } } as never))).toEqual({ kind: "own", model: "claude" });
    expect(quotaSummary(settings({ free_turns: { ...free, available: false } } as never))).toEqual({ kind: "unavailable" });
  });

  it("left is never negative", () => {
    expect(freeLeft({ limit: 3, used: 5 })).toBe(0);
  });

  it("left share for the bar stays within 0–1", () => {
    expect(freeLeftShare({ limit: 4, used: 1 })).toBe(0.75);
    expect(freeLeftShare({ limit: 3, used: 5 })).toBe(0);
    expect(freeLeftShare({ limit: 0, used: 0 })).toBe(0);
  });
});
