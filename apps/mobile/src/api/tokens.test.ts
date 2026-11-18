import { ApiError, ErrorCode, type TokenPair } from "@askfolio/core/api";
import { describe, expect, it, vi } from "vitest";
import { createTokenKeeper } from "./tokens";

const pair = (n: number): TokenPair => ({
  access_token: `a${n}`,
  refresh_token: `r${n}`,
  expires_in: 900,
  token_type: "Bearer",
  user: { id: "u_1", name: null, image: null, phone_last4: "8000" },
});

function memoryStore(initial: string | null) {
  let value = initial;
  return { load: async () => value, save: async (v: string | null) => void (value = v), peek: () => value };
}

describe("token keeper", () => {
  it("renews only once when several requests fail together", async () => {
    const store = memoryStore("r0");
    const refresh = vi.fn(async () => pair(1));
    const keeper = createTokenKeeper(store, refresh);
    const results = await Promise.all([keeper.renew(), keeper.renew(), keeper.renew()]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(results.map((r) => r?.access_token)).toEqual(["a1", "a1", "a1"]);
    expect(keeper.accessToken()).toBe("a1");
    expect(store.peek()).toBe("r1"); // 新的刷新令牌存起来了 (旧的已经作废)
  });

  it("signs out when the server says the session is gone", async () => {
    const store = memoryStore("r0");
    const gone = ApiError.of(ErrorCode.SESSION_EXPIRED, "gone");
    const keeper = createTokenKeeper(store, async () => Promise.reject(gone));
    const seen: unknown[] = [];
    keeper.onChange((u) => seen.push(u));
    await expect(keeper.renew()).rejects.toBe(gone);
    expect(store.peek()).toBeNull();
    expect(seen).toEqual([null]);
  });

  it("keeps the sign-in on a network error (try again later)", async () => {
    const store = memoryStore("r0");
    const keeper = createTokenKeeper(store, async () => Promise.reject(new TypeError("Network request failed")));
    await expect(keeper.renew()).rejects.toThrow();
    expect(store.peek()).toBe("r0");
  });

  it("without a stored refresh token there is nothing to renew", async () => {
    const keeper = createTokenKeeper(memoryStore(null), vi.fn());
    expect(await keeper.renew()).toBeNull();
  });
});
