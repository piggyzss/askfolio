import { describe, expect, it } from "vitest";
import { createHandoffCode, HANDOFF_TTL_SECONDS, loopbackCallback, readHandoffCode } from "./desktop";

const SECRET = "test-secret";
const USER = { id: "github:1", name: "Ada", image: null, phoneLast4: null };
const NOW = 1_800_000_000;

describe("桌面端登录的交接凭证", () => {
  it("签出来的凭证在有效期内能读回用户", async () => {
    const code = await createHandoffCode(USER, NOW, SECRET);
    expect(await readHandoffCode(code, NOW + 5, SECRET)).toEqual(USER);
  });

  it("过期、改过、换了密钥都不认", async () => {
    const code = await createHandoffCode(USER, NOW, SECRET);
    expect(await readHandoffCode(code, NOW + HANDOFF_TTL_SECONDS, SECRET)).toBeNull();
    const [body, signature] = code.split(".");
    const forged = `${btoa(JSON.stringify({ user: { ...USER, id: "github:2" }, exp: NOW + 60 }))}.${signature}`;
    expect(await readHandoffCode(forged, NOW, SECRET)).toBeNull();
    expect(await readHandoffCode(`${body}.${signature}`, NOW, "other-secret")).toBeNull();
    expect(await readHandoffCode("not-a-code", NOW, SECRET)).toBeNull();
  });
});

describe("跳回桌面 App 的地址", () => {
  it("只允许本机 127.0.0.1 的普通端口, state 要够长", () => {
    expect(loopbackCallback("51234", "a".repeat(32))).toBe("http://127.0.0.1:51234/callback");
    expect(loopbackCallback("80", "a".repeat(32))).toBeNull();
    expect(loopbackCallback("51234.5", "a".repeat(32))).toBeNull();
    expect(loopbackCallback("51234", "short")).toBeNull();
    expect(loopbackCallback("51234", "a".repeat(32) + "/../x")).toBeNull();
    expect(loopbackCallback(null, null)).toBeNull();
  });
});
