/**
 * Learn 还没上线时 (lib/features.ts 的 LEARN_ENABLED 关着) 标签里显示的内容:
 * 和其他空状态一样 - 居中, 插画 + 标题 + 一句说明, 告诉用户它会做什么. 没有按钮 (现在没什么可点的)
 */

import { LearnArt } from "@/components/illustrations/scenes";
import { Badge } from "@/components/ui/badge";
import { SparkleIcon } from "@/components/ui/icons";

export function LearnComingSoon() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
      <LearnArt className="w-40" />
      <div className="mt-4">
        <Badge icon={<SparkleIcon className="size-3 text-brand" />}>Coming soon</Badge>
      </div>
      <h2 className="mt-3 text-lg text-ink">Learn from your documents</h2>
      <p className="mt-1.5 max-w-sm text-sm text-balance text-graphite">
        Practice each section of your documents with quick checks, explain-it-back questions and flashcards, every
        answer checked against the original text.
      </p>
    </div>
  );
}
