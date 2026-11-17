/**
 * 设置页 "This month": 这个月 (UTC) 回答了几次, 用了多少 token, 免费回答和自己的 key 分开.
 * 只读展示, Server Component. 只算写完的回答 - 中途停止的没有用量记录.
 */

import { Card } from "@/components/ui/card";
import type { UsageSummary } from "@/lib/api/client";
import { getT } from "@/lib/i18n-server";

// 12345 → 12.3K: token 数动辄上万, 精确到个位没有意义
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export async function Usage({ usage }: { usage: UsageSummary }) {
  const t = (await getT()).settings.usage;
  return (
    <Card className="grid gap-6 sm:grid-cols-2">
      <Column title={t.free} data={usage.free} t={t} />
      <Column title={t.ownKey} data={usage.own_key} t={t} />
    </Card>
  );
}

type UsageText = Awaited<ReturnType<typeof getT>>["settings"]["usage"];

function Column({ title, data, t }: { title: string; data: UsageSummary["free"]; t: UsageText }) {
  return (
    <div>
      <p className="text-sm text-graphite">{title}</p>
      <p className="mt-2 text-sm text-graphite">
        <span className="text-[1.75rem] leading-none font-light tracking-[-0.02em] text-ink">{data.answers}</span>{" "}
        {t.answers(data.answers)}
      </p>
      <p className="mt-2 font-mono text-xs text-graphite">
        {t.tokens(compact.format(data.input_tokens), compact.format(data.output_tokens))}
      </p>
    </div>
  );
}
