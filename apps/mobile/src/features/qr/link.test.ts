import { describe, expect, it } from "vitest";
import { qrIdOf } from "./link";

describe("qrIdOf", () => {
  it("reads the id from an askfolio sign-in code", () => {
    expect(qrIdOf("askfolio://qr/AbC_123-xyzAbC_123-xyz")).toBe("AbC_123-xyzAbC_123-xyz");
  });
  it("ignores anything else", () => {
    expect(qrIdOf("https://example.com/qr/AbC_123-xyz")).toBeNull();
    expect(qrIdOf("askfolio://qr/short")).toBeNull();
    expect(qrIdOf("askfolio://qr/abc/../../x")).toBeNull();
  });
});
