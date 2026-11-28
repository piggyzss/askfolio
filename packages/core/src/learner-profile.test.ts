import { describe, expect, it } from "vitest";
import { defaultPurpose, DETAILS, detailFor, ROLES } from "./learner-profile";

describe("learner profile options", () => {
  it("has details for every role, and 'other' only where the backend allows it", () => {
    for (const r of ROLES) expect(DETAILS[r.key].length).toBeGreaterThan(0);
    expect(DETAILS.student).not.toContain("other");
  });

  it("drops a detail that does not belong to the new role", () => {
    expect(detailFor("student", "university")).toBe("university");
    expect(detailFor("worker", "university")).toBeNull();
    expect(detailFor(null, "university")).toBeNull();
  });

  it("defaults a new library's purpose to the first use picked", () => {
    expect(defaultPurpose({ uses: ["interview", "learn"] })).toBe("interview");
    expect(defaultPurpose({ uses: [] })).toBeNull();
    expect(defaultPurpose(null)).toBeNull();
  });
});
