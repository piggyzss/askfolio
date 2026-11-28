import { describe, expect, it } from "vitest";
import { isOlderVersion } from "./app-version";

describe("isOlderVersion", () => {
  it("compares numerically, part by part", () => {
    expect(isOlderVersion("1.0.9", "1.0.10")).toBe(true);
    expect(isOlderVersion("1.0.10", "1.0.9")).toBe(false);
    expect(isOlderVersion("1.2", "1.2.0")).toBe(false);
    expect(isOlderVersion("1.2.0", "1.2.1")).toBe(true);
    expect(isOlderVersion("2.0.0", "1.9.9")).toBe(false);
    expect(isOlderVersion("1.0.0", "1.0.0")).toBe(false);
  });

  it("never blocks on a missing or unreadable version", () => {
    expect(isOlderVersion("1.0.0", null)).toBe(false);
    expect(isOlderVersion("1.0.0", "")).toBe(false);
    expect(isOlderVersion("1.0.0", "v2")).toBe(false);
    expect(isOlderVersion("", "1.0.1")).toBe(false);
  });
});
