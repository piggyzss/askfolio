/**
 * 星星 (docs/ideas/platform/stars.md) 的界面规则, 网页和手机共用. 余额来自后端 GET /me/stars.
 */

import type { components } from "./api/api-types";

export type StarBalance = components["schemas"]["StarBalance"];

/** 一共能花几颗 (今天赠送的还剩的 + 奖励的 + 购买的) */
export function spendable(b: Pick<StarBalance, "daily_left" | "rewarded" | "bought">): number {
  return b.daily_left + b.rewarded + b.bought;
}

/**
 * 右上角的星星小胶囊 (定稿 N2b): 剩下的不够练一轮 (少于 costs.learn 颗) 才出现.
 * 还剩几颗写「还剩 3 颗」, 星星开心; 用完了写「明天回满」, 星星睡着.
 */
export function starsChip(b: Pick<StarBalance, "daily_left" | "rewarded" | "bought" | "costs">): { show: boolean; left: number; out: boolean } {
  const left = spendable(b);
  return { show: left < b.costs.learn, left, out: left <= 0 };
}

/** 今天赠送的还剩几成 (0–1): 星星方块上的进度条. 每天赠送配成 0 时是 0 */
export function dailyShare(b: Pick<StarBalance, "daily_left" | "daily_limit">): number {
  return b.daily_limit > 0 ? Math.min(1, Math.max(0, b.daily_left / b.daily_limit)) : 0;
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
