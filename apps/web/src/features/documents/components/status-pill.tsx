"use client";

import { useT } from "@/components/layout/locale-provider";
import { Pill } from "@/components/ui/pill";
import type { DocumentStatus } from "@/lib/api/client";

// 每种状态的颜色 (文字色 + 胶囊的底和边框). 文字在 ui.status 里
const STATUS: Record<DocumentStatus, string> = {
  pending: "text-warn bg-warn/8 border-warn/20",
  processing: "text-brand bg-brand/8 border-brand/20",
  ready: "text-ok bg-ok/8 border-ok/20",
  failed: "text-danger bg-danger/8 border-danger/20",
};

/** 文档状态胶囊; 进行中 (排队 / 处理中) 的圆点呼吸 */
export function StatusPill({ status }: { status: DocumentStatus }) {
  const label = useT().ui.status[status];
  return (
    <Pill className={STATUS[status]} pulse={status === "pending" || status === "processing"}>
      {label}
    </Pill>
  );
}
