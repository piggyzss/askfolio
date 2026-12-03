/**
 * 设置页「模型和用量」里的星星 (开着 features.stars 时代替「免费回答」那张卡; docs/ideas/platform/stars.md):
 * 和手机「我的」的星星方块同一个样子 (B2 + E1): 今天还剩几颗 / 每天几颗 + 品牌紫进度条 + 几小时后回满,
 * 细线下面「奖励 n · 购买 n · 不过期」; 加油包只在 iPhone App 里买, 网页上写一句. 只读, Server Component.
 */

import { dailyShare, untilRefill } from "@askfolio/core/stars";
import type { components } from "@askfolio/core/api";
import { StarArt, StarGlyph } from "@/components/illustrations/star";
import { getT } from "@/lib/i18n-server";
import { StarsDetailsButton } from "@/components/stars/stars-chip-button";

export async function StarBalanceCard({ balance }: { balance: components["schemas"]["StarBalance"] }) {
  const s = (await getT()).stars;
  const share = dailyShare(balance) * 100;
  const { hours } = untilRefill(balance.resets_at);
  return (
    <div className="relative">
      <div className="rounded-3xl bg-cream p-6">
        <p className="text-xs text-ink/60">{s.tile.eyebrow}</p>
        <p className="mt-1 font-mono text-5xl leading-none tracking-tight text-ink">
          {balance.daily_left}
          <span className="ml-2 text-lg text-ink/45">{s.tile.of(balance.daily_limit)}</span>
        </p>
        <div className="mt-4 h-2 w-3/5 overflow-hidden rounded-full bg-white/75" role="presentation">
          <div className="h-full rounded-full bg-brand" style={{ width: `${share}%` }} />
        </div>
        <p className="mt-2 text-xs text-ink/60">{s.tile.refill(hours)}</p>
        <div className="mt-5 flex items-center gap-2 border-t border-ink/8 pt-4 text-sm text-ink">
          <StarGlyph className="size-4" />
          <span>
            {s.tile.kept(balance.rewarded, balance.bought)}
            <span className="text-ink/60"> · {s.tile.keptNote}</span>
          </span>
          <span className="ml-auto text-xs text-ink/60">{s.packs.webNote}</span>
        </div>
        <StarsDetailsButton>{s.web.details} ›</StarsDetailsButton>
      </div>
      <StarArt className="pointer-events-none absolute -top-4 right-2 size-28 rotate-12" />
    </div>
  );
}
