/**
 * 学习首页紫色大方块: 当前知识库下一步做什么 (学习页只看当前这一个知识库).
 * 规则在 @askfolio/core/learn 的 learnHero (和网页 Learn 首页的主角卡片同一条, 有单元测试):
 *   resume    没做完的一轮: 「继续」
 *   next      否则下一节
 *   caughtUp  都熟了: 混在一起再练一轮
 *   none      还没有任何一节: 不放大方块
 */

import { learnHero, type LearnHero } from "@askfolio/core/learn";
import type { Library } from "@/features/learn/summary";

export type HomeHero = { library: Library; hero: Exclude<LearnHero, { kind: "none" }> } | null;

export function heroFor(library: Library): HomeHero {
  const hero = learnHero(library.documents, library.unfinished);
  return hero.kind === "none" ? null : { library, hero };
}
