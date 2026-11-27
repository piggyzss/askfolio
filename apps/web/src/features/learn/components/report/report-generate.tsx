"use client";

/** 「生成报告 / 重新生成」: 生成要等几秒 (后端统计 + 模型写点评), 按钮转圈; 失败把原因留在按钮下面 */

import { errorMessage } from "@askfolio/core/api";
import { useState, useTransition } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { SparkleIcon } from "@/components/ui/icons";
import { generateReportAction } from "../../actions";

export function GenerateButton({ kbId, again }: { kbId: string; again: boolean }) {
  const dict = useT();
  const t = dict.learn.report;
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant={again ? "secondary" : "primary"}
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await generateReportAction(kbId);
            if (!result.ok) setError(errorMessage(result.error, dict));
          })
        }
      >
        <SparkleIcon />
        {pending ? t.generating : again ? t.regenerate : t.generate}
      </Button>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
