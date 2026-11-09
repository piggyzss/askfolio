/**
 * 首页的产品预览 (服务端组件): 卡片四周的装饰插画 + 中间会动的卡片.
 *
 * 只有卡片需要浏览器里跑动画, 所以只有它是客户端组件 (answer-preview-card.tsx);
 * 装饰插画 (Folio, 星星, 气泡) 是纯 SVG, 在服务端渲染成 HTML, 不需要把它们的代码发到浏览器.
 */

import { FolioMark, SparkleMark } from "@/components/illustrations/scenes";
import { AnswerPreviewCard } from "./answer-preview-card";
import { TypingDots } from "@/components/ui/typing-dots";

export function AnswerPreview() {
  return (
    <div aria-hidden="true" className="relative h-full">
      <FolioMark className="absolute -top-[52px] right-12 z-10 w-[46px] rotate-6 md:-top-[70px] md:w-[60px]" />
      <SparkleMark color="butter" className="absolute -top-7 -left-3 z-10 w-9 md:-top-8 md:-left-7 md:w-11" />
      <SparkleMark color="coral" className="absolute top-1/3 -right-5 z-10 w-4 md:-right-8" />
      <SparkleMark color="sky" className="absolute -bottom-9 left-[64%] z-10 w-7" />
      <SparkleMark color="mint" className="absolute bottom-7 -left-10 z-10 hidden w-3.5 md:block" />
      <span className="absolute -bottom-6 -left-3 z-10 flex h-9 md:-left-7 items-center gap-1 rounded-full rounded-bl-md bg-art-butter px-3.5 -rotate-6">
        <TypingDots className="size-1.5 bg-art-ink/70" />
      </span>
      <AnswerPreviewCard />
    </div>
  );
}
