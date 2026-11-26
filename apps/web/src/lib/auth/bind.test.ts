import { describe, expect, it } from "vitest";
import { packBind, readBind } from "./bind";

const SECRET = "test-secret";

describe("bind cookie", () => {
  it("gives back the user only for the same provider, before it expires, with a valid signature", async () => {
    const cookie = await packBind("u_1", "github", 1000, SECRET);
    expect(await readBind(cookie, "github", 2000, SECRET)).toBe("u_1");
    expect(await readBind(cookie, "google", 2000, SECRET)).toBeNull(); // 别的一家
    expect(await readBind(cookie, "github", 1000 + 301_000, SECRET)).toBeNull(); // 过期
    expect(await readBind(cookie, "github", 2000, "another-secret")).toBeNull(); // 签名对不上
  });

  it("rejects a cookie whose user was changed", async () => {
    const cookie = await packBind("u_1", "github", 1000, SECRET);
    const [, sig] = cookie.split(".");
    const forged = `${btoa(JSON.stringify({ uid: "u_2", provider: "github", exp: 999_999 }))}.${sig}`;
    expect(await readBind(forged, "github", 2000, SECRET)).toBeNull();
    expect(await readBind(undefined, "github", 2000, SECRET)).toBeNull();
  });
});
