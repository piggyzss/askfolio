/**
 * 设置页 "Free answers": 平台免费额度今天用了几次, 什么时候重置, 用的是哪个模型.
 * 只读展示, Server Component.
 */

import { hoursUntil } from "@askfolio/core/format";
import { freeLeft } from "@askfolio/core/quota";
import { Card } from "@/components/ui/card";
import type { LlmSettings } from "@/lib/api/client";
import { Rich } from "@/components/ui/rich";
import { getT } from "@/lib/i18n-server";

export async function FreeTurns({ turns }: { turns: LlmSettings["free_turns"] }) {
  const t = (await getT()).settings.freeTurns;
  if (!turns.available) {
    return (
      <Card>
        <p className="text-sm text-graphite">
          <Rich text={t.unavailable} em="text-ink" />
        </p>
      </Card>
    );
  }

  const left = freeLeft(turns);
  // 夹在 0-100%: 每日次数配成 0, 或调低次数后已用数超过上限时, 条也不会越界
  const usedPercent = turns.limit > 0 ? Math.min(100, (turns.used / turns.limit) * 100) : 100;
  // 页面每次请求都在服务端重新渲染, 所以这里取的就是 "现在"
  const hours = hoursUntil(turns.resets_at);
  const remaining = t.remaining(turns.limit);
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-sm text-graphite">
          {remaining.before}
          <span className="text-[1.75rem] leading-none font-light tracking-[-0.02em] text-ink">{left}</span>
          {remaining.after}
        </p>
        <p className="font-mono text-xs text-graphite">{t.resetsIn(hours)}</p>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-canvas" role="presentation">
        <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${usedPercent}%` }} />
      </div>
      <p className="mt-3 text-xs text-graphite">
        {t.answeredBy}
        <span className="font-mono">{turns.model}</span>
      </p>
      {/* 只用网页的人每天少几次: 告诉他怎么变多 (在 App 里登录过一次) */}
      {turns.app_limit != null && <p className="mt-2 text-sm text-ink">{t.appMore(turns.app_limit)}</p>}
    </Card>
  );
}
