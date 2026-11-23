import { describe, expect, it } from "vitest";
import { onboardingStep } from "./onboarding";

describe("onboardingStep", () => {
  it("guides until there is at least one document anywhere", () => {
    expect(onboardingStep([])).toBe(0);
    expect(onboardingStep([{ document_count: 0 }, { document_count: 0 }])).toBe(1);
    expect(onboardingStep([{ document_count: 0 }, { document_count: 2 }])).toBeNull();
  });
});
