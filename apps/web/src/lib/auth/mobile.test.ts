import { describe, expect, it } from "vitest";
import { appRedirect, isCodeChallenge } from "./mobile";

describe("appRedirect", () => {
  it("accepts the app's own scheme", () => {
    expect(appRedirect("askfolio://auth", false)).toBe("askfolio://auth");
  });

  it("accepts Expo Go only in development", () => {
    const expo = "exp://192.168.1.5:8081/--/auth";
    expect(appRedirect(expo, true)).toBe(expo);
    expect(appRedirect(expo, false)).toBeNull();
  });

  it("refuses websites and junk (handoff must not send codes elsewhere)", () => {
    for (const uri of ["https://evil.example/cb", "http://127.0.0.1:9/cb", "javascript:alert(1)", "not a url", null]) {
      expect(appRedirect(uri, true)).toBeNull();
    }
    expect(appRedirect("askfolio://user:pw@auth", true)).toBeNull();
  });
});

describe("isCodeChallenge", () => {
  it("is a 43-char base64url string", () => {
    expect(isCodeChallenge("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")).toBe(true);
    expect(isCodeChallenge("short")).toBe(false);
    expect(isCodeChallenge("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw+cM")).toBe(false);
    expect(isCodeChallenge(null)).toBe(false);
  });
});
