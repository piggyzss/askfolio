"use client";

/**
 * 「生成报告 / 重新生成」: 学习报告页紫色海报右上角的半透明胶囊 (和手机端同一种).
 * 生成要等几秒 (后端统计 + 模型写点评), 图标转圈; 失败把原因留在胶囊下面.
 */

import { errorMessage } from "@askfolio/core/api";
import { useState, useTransition } from "react";
import { useAiConsentGate } from "@/components/consent/ai-consent";
import { useT } from "@/components/layout/locale-provider";
import { RetryIcon } from "@/components/ui/icons";
import { generateReportAction } from "../../actions";

export function GenerateButton({ kbId, again }: { kbId: string; again: boolean }) {
  const dict = useT();
  const t = dict.learn.report;
  const { ensure } = useAiConsentGate();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            if (!(await ensure("report"))) return; // 第一次用 AI: 先弹同意 (components/consent)
            setError(null);
            const result = await generateReportAction(kbId);
            if (!result.ok) setError(errorMessage(result.error, dict));
          })
        }
        className="inline-flex h-9 shrink-0 items-center whitespace-nowrap gap-1.5 rounded-full bg-on-fill/15 px-4 text-sm font-medium text-on-fill transition hover:bg-on-fill/25 disabled:cursor-wait focus-ring"
      >
        <RetryIcon className={`size-3.5 ${pending ? "animate-spin" : ""}`} />
        {pending ? t.generating : again ? t.regenerate : t.generate}
      </button>
      {error && <p className="max-w-64 rounded-xl bg-surface px-3 py-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
