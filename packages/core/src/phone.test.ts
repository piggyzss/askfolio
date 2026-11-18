import { describe, expect, it } from "vitest";
import { isMainlandMobile, normalizePhone } from "./phone";

describe("phone", () => {
  it("strips spaces, dashes and the +86 prefix", () => {
    expect(normalizePhone("+86 138-0013-8000")).toBe("13800138000");
    expect(normalizePhone("8613800138000")).toBe("13800138000");
  });
  it("accepts only mainland mobiles", () => {
    expect(isMainlandMobile("13800138000")).toBe(true);
    expect(isMainlandMobile("12800138000")).toBe(false);
    expect(isMainlandMobile("1380013800")).toBe(false);
  });
});
