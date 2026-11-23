import { describe, expect, it } from "vitest";
import { displayName } from "./user";

const phoneUser = (last4: string) => `用户 ${last4}`;

describe("displayName", () => {
  it("name, then email, then phone tail, then empty", () => {
    expect(displayName({ name: "豆豆", email: "a@b.c", phoneLast4: "8000" }, phoneUser)).toBe("豆豆");
    expect(displayName({ name: null, email: "a@b.c", phoneLast4: "8000" }, phoneUser)).toBe("a@b.c");
    expect(displayName({ name: null, phoneLast4: "8000" }, phoneUser)).toBe("用户 8000");
    expect(displayName({ name: null }, phoneUser)).toBe("");
  });
});
