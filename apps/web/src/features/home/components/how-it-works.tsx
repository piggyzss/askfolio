/**
 * 首页 "How it works": 四步, 每步一张插画 + 编号 + 标题 + 一句说明.
 * 上传 → 索引 → 提问 → 学习: 后面三步对应知识库页的三个标签 (Documents 里能看到索引的进度).
 * 只给还没开始用的人看 (没登录, 或者登录了但还没有知识库); 已经在用的人不需要它, 首页直接是自己的列表.
 *
 * 不用卡片: 四张插画直接放在页面上, 编号之间连一条虚线 - 一眼看出是 "先, 后, 再" 的流程, 页面也更透气.
 */

import { AskArt, IndexArt, LearnArt, UploadArt } from "@/components/illustrations/scenes";
import { SectionHeader } from "@/components/ui/section-header";
import { getT } from "@/lib/i18n-server";

// 每一步的插画; 标题和说明在 packages/core/src/locales (home.howItWorks.steps), 顺序一一对应
const ARTS = [UploadArt, IndexArt, AskArt, LearnArt];

export async function HowItWorks({ className = "" }: { className?: string }) {
  const t = (await getT()).home.howItWorks;
  const steps = t.steps.map((s, i) => ({ ...s, Art: ARTS[i] }));
  return (
    <section className={className}>
      <SectionHeader title={t.title} description={t.description} />
      <ol className="relative mt-10 grid gap-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
        {/* 一层往四周渐隐的页面底色: 没有卡片之后, 文字不直接压在首页的背景纹理上 */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-10 -inset-y-8 bg-canvas [mask-image:radial-gradient(closest-side,black_55%,transparent)]"
        />
        {/* 连接四个编号的虚线 (只在四栏并排时): 高度 = 插画区 h-36 + 编号的 mt-5 + 编号半径; 左右各缩进半栏 */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[11.25rem] right-[12.5%] left-[12.5%] hidden border-t-2 border-dashed border-brand/25 lg:block"
        />
        {steps.map(({ Art, title, text }, i) => (
          // group: 悬停整步时插画上浮, 编号变成实心, 标题变品牌色
          <li key={title} className="group relative flex flex-col items-center text-center">
            <div className="grid h-36 place-items-center transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
              <Art className="w-40" />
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
