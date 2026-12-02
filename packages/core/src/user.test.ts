import { describe, expect, it } from "vitest";
import { canUnlink, displayName, nicknameToSave, shownName, signInRows } from "./user";

const phoneUser = (last4: string) => `用户 ${last4}`;

describe("displayName", () => {
  it("name, then email, then phone tail, then empty", () => {
    expect(displayName({ name: "豆豆", email: "a@b.c", phoneLast4: "8000" }, phoneUser)).toBe("豆豆");
    expect(displayName({ name: null, email: "a@b.c", phoneLast4: "8000" }, phoneUser)).toBe("a@b.c");
    expect(displayName({ name: null, phoneLast4: "8000" }, phoneUser)).toBe("用户 8000");
    expect(displayName({ name: null }, phoneUser)).toBe("");
  });
});

describe("昵称", () => {
  const profile = { nickname: null, provider_name: "Ada" };
  it("显示: 设过昵称用昵称, 没设过用登录方式带来的名字", () => {
    expect(shownName(profile)).toBe("Ada");
    expect(shownName({ ...profile, nickname: "小艾" })).toBe("小艾");
    expect(shownName({})).toBe("");
  });
  it("要存的: 去掉首尾空格; 空或和登录名一样 = 不自定义 (null)", () => {
    expect(nicknameToSave("  小艾 ", profile)).toBe("小艾");
    expect(nicknameToSave("Ada", profile)).toBeNull();
    expect(nicknameToSave("   ", profile)).toBeNull();
    expect(nicknameToSave("x", null)).toBe("x");
  });
});

describe("sign-in methods", () => {
  it("shows bound rows plus bindable ones, in a fixed order", () => {
    expect(signInRows(["apple"], ["github", "google"])).toEqual(["github", "google", "apple"]);
    expect(signInRows([], ["phone", "github", "google", "apple"])).toEqual(["phone", "github", "google", "apple"]);
  });
  it("the last method can't be unlinked", () => {
    expect(canUnlink([1])).toBe(false);
    expect(canUnlink([1, 2])).toBe(true);
  });
});
