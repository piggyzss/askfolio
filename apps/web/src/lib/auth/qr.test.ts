import { describe, expect, it } from "vitest";
import { deviceLabel, newPkce, packCookie, verifierFor } from "./qr";
import { isCodeChallenge } from "./mobile";

describe("deviceLabel", () => {
  it("names the browser and the system, without versions", () => {
    const mac =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    expect(deviceLabel(mac)).toBe("Chrome · macOS");
    const edge = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0";
    expect(deviceLabel(edge)).toBe("Edge · Windows");
    const safari = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
    expect(deviceLabel(safari)).toBe("Safari · macOS");
  });

  it("falls back when nothing is recognised", () => {
    expect(deviceLabel(null)).toBe("Web browser");
    expect(deviceLabel("curl/8.0")).toBe("Web browser");
  });
});

describe("pkce and cookie", () => {
  it("makes a challenge the backend accepts", () => {
    expect(isCodeChallenge(newPkce().challenge)).toBe(true);
  });

  it("only gives the verifier back for the same QR code", () => {
    const cookie = packCookie("abc_DEF-1", "verifier");
    expect(verifierFor(cookie, "abc_DEF-1")).toBe("verifier");
    expect(verifierFor(cookie, "another")).toBeNull();
    expect(verifierFor(undefined, "abc_DEF-1")).toBeNull();
  });
});
