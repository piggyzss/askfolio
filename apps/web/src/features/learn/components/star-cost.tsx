"use client";

/**
 * 开新的一轮花几颗星星 (features.stars 开着时): 知识库页 (Server Component) 取一次余额, 把「练一轮几颗」交给 LearnPanel,
 * 这里用 context 往下传; 开练的按钮后面标一个「4 ★」(接着做不花, 不标). 星星没开时是 null, 什么都不标.
 */

import { createContext, useContext } from "react";
import { StarGlyph } from "@/components/illustrations/star";

const Cost = createContext<number | null>(null);

export const StarCostProvider = Cost.Provider;

export function StarCostMark() {
  const n = useContext(Cost);
  if (n === null) return null;
  return (
    <span className="ml-1.5 inline-flex items-center gap-0.5 font-mono text-xs opacity-85">
      {n}
      <StarGlyph className="size-3.5" />
    </span>
  );
}
