/**
 * 星星余额 (GET /me/stars), 几个页面共用一份: 「我的」的方块、提问页的小胶囊、用完时的抽屉.
 * 花了星星的地方 (问完一次、开了一轮、识别了一页) 调 refreshStars(), 各处一起更新.
 * 开关 features.stars 关着时不取 (hook 返回 null), 页面照旧显示原来的「今天还剩几次」.
 */

import type { StarBalance } from "@askfolio/core/stars";
import { useFocusEffect } from "expo-router";
import { useCallback, useSyncExternalStore } from "react";
import { getStars } from "@/api/client";
import { useFeatures } from "@/features/app-config/app-config";

let balance: StarBalance | null = null;
const listeners = new Set<() => void>();

function set(next: StarBalance | null) {
  balance = next;
  listeners.forEach((l) => l());
}

let inflight: Promise<void> | null = null;
// 开关开着 (有页面用过 useStars 且 features.stars 开着) 才去取; 关着时花了次数的地方调 refreshStars 也不发请求
let enabled = false;

/** 重新取一次余额 (同时多处要, 只发一次请求). 取不到就留着上一次的 */
export function refreshStars(): Promise<void> {
  if (!enabled) return Promise.resolve();
  inflight ??= getStars()
    .then(set)
    .catch(() => undefined)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** 当前余额; 开关关着或还没取到时是 null. 每次回到用它的页面都重新取 (网页上可能花过) */
export function useStars(): StarBalance | null {
  const on = useFeatures().stars;
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => balance,
  );
  useFocusEffect(
    useCallback(() => {
      enabled = on;
      if (on) void refreshStars();
    }, [on]),
  );
  return on ? value : null;
}

/** 这个动作花几颗 (按钮上标出来); 星星没开 / 还没取到时是 null, 按钮照旧不标 */
export function useStarCost(what: "ask" | "learn" | "photo"): number | null {
  const balance = useStars();
  return balance ? balance.costs[what] : null;
}
