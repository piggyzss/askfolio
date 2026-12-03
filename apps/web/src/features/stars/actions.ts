"use server";

/** 星星弹窗打开时取的数据 (components/stars/stars-dialog.tsx): 余额 + 下一个答题 / 天数里程碑 (取不到里程碑就空着, 弹窗照样显示) */

import type { StarsData } from "@/components/stars/stars-dialog";
import { type ActionResult, attempt } from "@/lib/action-result";
import { getNextMilestones, getStars } from "@/lib/api/client";

export async function loadStarsAction(): Promise<ActionResult<StarsData>> {
  return attempt(async () => {
    const [balance, next] = await Promise.all([getStars(), getNextMilestones().catch(() => [])]);
    return { balance, next };
  });
}
