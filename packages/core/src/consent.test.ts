import { describe, expect, it } from "vitest";
import { AI_CONSENT_VERSION, hasAiConsent } from "./consent";

describe("AI 使用同意", () => {
  it("只认现在这一版", () => {
    expect(hasAiConsent(AI_CONSENT_VERSION)).toBe(true);
    expect(hasAiConsent("2")).toBe(false);
    expect(hasAiConsent(null)).toBe(false);
  });
});
