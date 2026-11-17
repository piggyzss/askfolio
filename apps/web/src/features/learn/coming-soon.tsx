/**
 * Learn 还没上线时 (lib/features.ts 的 LEARN_ENABLED 关着) 标签里显示的内容:
 * 和其他空状态一样 - 居中, 插画 + 标题 + 一句说明, 告诉用户它会做什么. 没有按钮 (现在没什么可点的)
 */

import { LearnArt } from "@/components/illustrations/scenes";
import { Badge } from "@/components/ui/badge";
import { SparkleIcon } from "@/components/ui/icons";
import { getT } from "@/lib/i18n-server";

export async function LearnComingSoon() {
  const t = (await getT()).learn.comingSoon;
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
      <LearnArt className="w-40" />
      <div className="mt-4">
        <Badge icon={<SparkleIcon className="size-3 text-brand" />}>{t.badge}</Badge>
      </div>
      <h2 className="mt-3 text-lg text-ink">{t.title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-balance text-graphite">
        {t.text}
      </p>
    </div>
  );
}
