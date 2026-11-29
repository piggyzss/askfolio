"use client";

/**
 * 客户端组件读功能开关: useFeatures(). 值由根布局在服务端取好 (lib/features.ts 的 getFeatures) 传进来,
 * 浏览器不再单独请求.
 */

import { createContext, useContext } from "react";
import type { Features } from "@/lib/features";

const FeaturesContext = createContext<Features | null>(null);

export function FeaturesProvider({ features, children }: { features: Features; children: React.ReactNode }) {
  return <FeaturesContext.Provider value={features}>{children}</FeaturesContext.Provider>;
}

export function useFeatures(): Features {
  const f = useContext(FeaturesContext);
  if (!f) throw new Error("useFeatures must be used inside FeaturesProvider");
  return f;
}
