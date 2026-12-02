/**
 * 拍照和网页导入今天还剩多少 (GET /import-quotas): 入口上显示「今天还剩 7 / 10」, 用完之前就知道
 * (docs/ideas/platform/quota-notice.md 第 2 条). 每次回到这一页重新取 (刚拍完几页回来, 数字要对);
 * 传 active 的 (网页导入的抽屉) 还会在它变成 true (抽屉打开) 时再取一次.
 * 取不到 (没网、旧后端) 就是 null: 入口照常显示, 只是不带这句.
 */

import type { components } from "@askfolio/core/api";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { getImportQuotas } from "@/api/client";

export type ImportQuotas = components["schemas"]["ImportQuotas"];

export function useImportQuotas(active = true): ImportQuotas | null {
  const [quotas, setQuotas] = useState<ImportQuotas | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!active) return;
      let live = true;
      getImportQuotas()
        .then((q) => live && setQuotas(q))
        .catch(() => live && setQuotas(null));
      return () => {
        live = false;
      };
    }, [active]),
  );
  return quotas;
}
