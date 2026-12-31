"use client";

/**
 * 「查找过程」: 复杂问题交给智能体自己查时 (后端 app/modules/ask/agent/), 回答上面一个能收起的框,
 * 每查一步多一行 (docs/ideas/agent/agentic-rag.md 第三节). 默认展开, 回答写完后保留, 可以手动收起.
 * 简单问题没有这个框.
 *
 *   计划   Need: (1) … (2) …           ← 模型写的那一句, 和问题同一种语言
 *   ✓ 搜索「退款状态」      4 段 · 2 份文档
 *   ✓ 打开《售后 PRD》的目录   6 节
 *   ✓ 读「售后单生命周期」
 *   自查   两条都找到了
 *   … 正在写回答                       ← 查完了、第一个字还没到时
 *
 * 文案按 kind / tool 从字典里取 (后端只给结构化的字段), 中英文都对得上.
 */

import type { AskStep } from "@askfolio/core/sse";
import { useT } from "@/components/layout/locale-provider";
import { Collapsible } from "@/components/ui/collapsible";
import { CheckIcon } from "@/components/ui/icons";
import { TypingDots } from "@/components/ui/typing-dots";

type Copy = ReturnType<typeof useT>["ask"]["steps"];

function describe(step: AskStep, t: Copy): { label: string; detail: string } {
  if (step.kind === "plan") return { label: t.plan, detail: step.text };
  if (step.kind === "check") return { label: t.check, detail: step.text };
  if (step.kind === "limit") return { label: t.limit, detail: "" };
  const detail = step.error
    ? t.failed
    : step.tool === "search"
      ? t.found(step.passages ?? 0, step.docs ?? 0)
      : step.tool === "get_outline" && step.sections !== null
        ? t.sections(step.sections)
        : step.tool === "list_documents" && step.docs !== null
          ? t.docs(step.docs)
          : "";
  const label =
    step.tool === "search"
      ? t.search(step.target)
      : step.tool === "list_documents"
        ? t.listDocuments
        : step.tool === "get_outline"
          ? t.outline(step.target)
          : step.tool === "read_section"
            ? t.readSection(step.target)
            : step.tool === "list_topics"
              ? t.listTopics
              : step.tool === "concept_relations"
                ? t.conceptRelations(step.target)
                : step.target;
  return { label, detail };
}

export function SearchSteps({ steps, writing }: { steps: AskStep[]; writing: boolean }) {
  const t = useT().ask.steps;
  // Repeated calls are emitted for evaluation, but they were blocked and never executed.
  const visibleSteps = steps.filter((step) => !step.repeated);
  const tools = visibleSteps.filter((s) => s.kind === "tool").length;
  return (
    <div className="mb-3 rounded-2xl border border-line bg-surface">
      <Collapsible defaultOpen summary={<span className="flex-1 text-graphite">{t.title(tools)}</span>}>
        <ol className="space-y-1.5 px-3 pt-1 pb-3 text-sm">
          {visibleSteps.map((step, i) => {
            const { label, detail } = describe(step, t);
            const tool = step.kind === "tool";
            return (
              <li key={i} className="flex items-baseline gap-2">
                {tool ? (
                  <CheckIcon className={`size-3.5 shrink-0 translate-y-0.5 ${step.error ? "text-graphite/50" : "text-brand"}`} />
                ) : (
                  <span className="w-3.5 shrink-0" aria-hidden />
                )}
                <span className={`min-w-0 ${tool ? "text-ink" : "text-graphite"}`}>
                  {tool ? label : <span className="text-ink">{label}</span>}
                  {detail && (
                    <span className={tool ? "ml-2 font-mono text-xs text-graphite" : "ml-2"}>{detail}</span>
                  )}
                </span>
              </li>
            );
          })}
          {writing && (
            <li className="flex items-end gap-2 text-graphite">
              <span className="w-3.5 shrink-0" aria-hidden />
              {t.writing}
              <span className="mb-[5px] flex gap-[3px]">
                <TypingDots className="size-[3px] bg-graphite" />
              </span>
            </li>
          )}
        </ol>
      </Collapsible>
    </div>
  );
}
