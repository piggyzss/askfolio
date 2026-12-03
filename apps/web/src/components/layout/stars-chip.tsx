/**
 * 星星快用完时顶栏右边的小胶囊 (定稿 N2b, 和手机同一个样子): 网页顶栏放在搜索框后面, 桌面 App 放在紫色顶栏右边.
 * 平时不显示: 开着星星 (features.stars)、登录了、剩下的不够练一轮 (少于 costs.learn 颗) 才出现.
 * 点了打开星星弹窗 (components/stars/stars-dialog.tsx); 加油包只在 iPhone App 里买.
 * Server Component: 每次渲染顶栏取一次余额 (GET /me/stars, 很轻); 取不到就不显示.
 */

import { starsChip } from "@askfolio/core/stars";
import { StarArt } from "@/components/illustrations/star";
import { StarsChipButton } from "@/components/stars/stars-chip-button";
import { getStars } from "@/lib/api/client";
import { getT } from "@/lib/i18n-server";

export async function StarsChip() {
  const balance = await getStars().catch(() => null);
  if (!balance) return null;
  const chip = starsChip(balance);
  if (!chip.show) return null;
  const s = (await getT()).stars;
  const text = chip.out ? s.chip.out : s.chip.left(chip.left);
  return (
    <StarsChipButton
      label={text}
      className="relative ml-3 inline-flex h-7 shrink-0 items-center rounded-full border border-state-mastered-line bg-star-chip pr-3 pl-8 text-[13px] font-medium whitespace-nowrap text-star-chip-text transition hover:brightness-[0.98] focus-ring"
    >
      <StarArt mood={chip.out ? "sleep" : "happy"} className="pointer-events-none absolute -top-2.5 -left-3 size-[38px] -rotate-12" />
      {text}
    </StarsChipButton>
  );
}
