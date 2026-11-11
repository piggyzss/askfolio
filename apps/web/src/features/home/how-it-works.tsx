/**
 * 首页 "How it works": 三步, 每步一张插画 + 编号 + 标题 + 一句说明.
 * 只给还没开始用的人看 (没登录, 或者登录了但还没有知识库); 已经在用的人不需要它, 首页直接是自己的列表.
 *
 * 不用卡片: 三张插画直接放在页面上, 编号之间连一条虚线 - 一眼看出是 "先, 后, 再" 的流程, 页面也更透气.
 */

import { AskArt, IndexArt, UploadArt } from "@/components/illustrations/scenes";
import { SectionHeader } from "@/components/ui/section-header";

const STEPS = [
  {
    Art: UploadArt,
    title: "Upload your files",
    text: "Drop in Markdown or plain-text documents: handbooks, notes, specs.",
  },
  {
    Art: IndexArt,
    title: "We index them",
    text: "Each file is split into passages in the background, ready to be searched.",
  },
  {
    Art: AskArt,
    title: "Ask, get cited answers",
    text: "Answers come from your documents, with numbered sources you can open.",
  },
];

export function HowItWorks({ className = "" }: { className?: string }) {
  return (
    <section className={className}>
      <SectionHeader title="How it works" description="Three steps from a pile of files to answers." />
      <ol className="relative mt-10 grid gap-12 md:grid-cols-3 md:gap-6">
        {/* 一层往四周渐隐的页面底色: 没有卡片之后, 文字不直接压在首页的背景纹理上 */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-10 -inset-y-8 bg-canvas [mask-image:radial-gradient(closest-side,black_55%,transparent)]"
        />
        {/* 连接三个编号的虚线 (只在三栏并排时): 高度 = 插画区 h-36 + 编号的 mt-5 + 编号半径 */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[11.25rem] right-[16.67%] left-[16.67%] hidden border-t-2 border-dashed border-brand/25 md:block"
        />
        {STEPS.map(({ Art, title, text }, i) => (
          // group: 悬停整步时插画上浮, 编号变成实心, 标题变品牌色
          <li key={title} className="group relative flex flex-col items-center text-center">
            <div className="grid h-36 place-items-center transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
              <Art className="w-44" />
            </div>
            <span className="mt-5 grid size-8 place-items-center rounded-full bg-surface font-mono text-xs text-brand ring-1 ring-brand/30 transition-colors duration-200 group-hover:bg-brand group-hover:text-on-fill group-hover:ring-brand">
              0{i + 1}
            </span>
            <p className="mt-4 text-base font-medium text-ink transition-colors duration-200 group-hover:text-brand">{title}</p>
            <p className="mt-1 max-w-64 text-sm leading-relaxed text-graphite">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
