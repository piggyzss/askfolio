import { BookIcon, SparkleIcon } from "@/components/ui/icons";

/**
 * 主视觉右栏的产品预览：一问一答 + 引用来源。纯展示，和知识库页提问框同一套外观。
 * 内容是示例，演示的是带引用的回答（检索 + 引用在 Day 6 接入）。
 */
export function AnswerPreview() {
  return (
    <div aria-hidden="true" className="flex h-full flex-col rounded-2xl border border-line-strong bg-surface p-5 shadow-composer-focus">
      <div className="flex items-center justify-between border-b border-line pb-4">
        <span className="flex items-center gap-2 text-sm font-medium text-ink">
          <BookIcon className="size-4 text-graphite" />
          Product handbook
        </span>
        <span className="font-mono text-xs text-graphite">12 docs</span>
      </div>

      {/* 提问：靠右的气泡 */}
      <div className="mt-5 flex justify-end">
        <p className="max-w-[85%] rounded-xl rounded-br-md bg-canvas px-4 py-2.5 text-sm text-ink">
          What&apos;s the refund policy for annual plans?
        </p>
      </div>

      {/* 回答：正文 + 品牌色的引用角标 */}
      <div className="mt-4 flex gap-3">
        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-brand/10 text-brand">
          <SparkleIcon />
        </span>
        <p className="text-sm leading-relaxed text-graphite">
          Annual plans can be refunded in full within <span className="text-ink">30 days</span> of purchase
          <sup className="ml-0.5 font-mono text-[0.7em] text-brand">1</sup>. After that, unused months become{" "}
          <span className="text-ink">account credit</span>
          <sup className="ml-0.5 font-mono text-[0.7em] text-brand">2</sup>.
        </p>
      </div>

      {/* 来源：回答引用的文档。mt-auto 把它推到卡片底部，和左栏「新建」按钮的底边对齐 */}
      <div className="mt-auto flex flex-wrap gap-2 pt-5 pl-9">
        {["billing-faq.md", "terms-2026.md"].map((name, i) => (
          <span key={name} className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-2 py-1 font-mono text-xs text-graphite">
            <span className="text-brand">{i + 1}</span>
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}
