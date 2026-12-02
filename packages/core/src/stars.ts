/**
 * 星星 (docs/ideas/platform/stars.md) 的界面规则, 网页和手机共用. 余额来自后端 GET /me/stars.
 */

import type { components } from "./api/api-types";

export type StarBalance = components["schemas"]["StarBalance"];

/** 一共能花几颗 (今天赠送的还剩的 + 奖励的 + 购买的) */
export function spendable(b: Pick<StarBalance, "daily_left" | "rewarded" | "bought">): number {
  return b.daily_left + b.rewarded + b.bought;
}

/** 剩这么多 (含) 以下, 提问 / 练习页浮出「今天还剩 n 颗」的小胶囊 */
export const LOW_STARS = 3;

export function isLow(b: Pick<StarBalance, "daily_left" | "rewarded" | "bought">): boolean {
  const n = spendable(b);
  return n > 0 && n <= LOW_STARS;
}

/** 离回满还有多久 (整小时 / 分钟, 向下取整; 已经过了是 0) */
export function untilRefill(resetsAt: string, now: Date = new Date()): { hours: number; minutes: number } {
  const ms = Math.max(0, new Date(resetsAt).getTime() - now.getTime());
  const total = Math.floor(ms / 60_000);
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/** 加油包 (价格是美元的初稿; 上架后以 App Store 给的本地价格为准). best = 推荐的那一包 */
export const STAR_PACKS = [
  { key: "small", productId: "askfolio.stars.100", stars: 100, usd: 0.99, best: false },
  { key: "exam", productId: "askfolio.stars.350", stars: 350, usd: 2.99, best: true },
  { key: "sprint", productId: "askfolio.stars.800", stars: 800, usd: 5.99, best: false },
] as const;
export type StarPack = (typeof STAR_PACKS)[number];

/** 比最小的一包每颗便宜百分之几 (最小的一包是 0) */
export function packSaving(pack: StarPack): number {
  const base = STAR_PACKS[0].usd / STAR_PACKS[0].stars;
  return Math.round((1 - pack.usd / pack.stars / base) * 100);
}
