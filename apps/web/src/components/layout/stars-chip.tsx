/**
 * 星星快用完时顶栏右边的小胶囊 (定稿 N2b, 和手机同一个样子): 网页顶栏放在搜索框后面, 桌面 App 放在紫色顶栏右边.
 * 平时不显示: 开着星星 (features.stars)、登录了、剩下的不够练一轮 (少于 costs.learn 颗) 才出现.
 * 点了去设置页「模型和用量」(那里有星星卡); 加油包只在 iPhone App 里买.
 * Server Component: 每次渲染顶栏取一次余额 (GET /me/stars, 很轻); 取不到就不显示.
 */

import Link from "next/link";
import { spendable } from "@askfolio/core/stars";
import { StarArt } from "@/components/illustrations/star";
import { getStars } from "@/lib/api/client";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

export async function StarsChip() {
  const balance = await getStars().catch(() => null);
  if (!balance) return null;
  const left = spendable(balance);
  if (left >= balance.costs.learn) return null;
  const s = (await getT()).stars;
  const text = left > 0 ? s.chip.left(left) : s.chip.out;
  return (
    <Link
      href={routes.settingsModel}
      aria-label={text}
      className="relative ml-3 inline-flex h-7 shrink-0 items-center rounded-full border border-state-mastered-line bg-star-chip pr-3 pl-8 text-[13px] font-medium whitespace-nowrap text-star-chip-text transition hover:brightness-[0.98] focus-ring"
    >
      <StarArt mood={left > 0 ? "happy" : "sleep"} className="pointer-events-none absolute -top-2.5 -left-3 size-[38px] -rotate-12" />
      {text}
    </Link>
  );
}
