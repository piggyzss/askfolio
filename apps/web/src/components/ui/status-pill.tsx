import type { DocumentStatus } from "@/lib/api/client";

// 每种状态: 文字 + 颜色 (文字色, 胶囊的底和边框)
const STATUS: Record<DocumentStatus, { label: string; text: string; pill: string }> = {
  pending: { label: "Queued", text: "text-warn", pill: "bg-warn/8 border-warn/20" },
  processing: { label: "Processing", text: "text-brand", pill: "bg-brand/8 border-brand/20" },
  ready: { label: "Ready", text: "text-ok", pill: "bg-ok/8 border-ok/20" },
  failed: { label: "Failed", text: "text-danger", pill: "bg-danger/8 border-danger/20" },
};

/** 文档状态: 半透明底 + 同色细边框的小胶囊, 前面一个圆点 (进行中的圆点呼吸) */
export function StatusPill({ status }: { status: DocumentStatus }) {
  const { label, text, pill } = STATUS[status];
  const busy = status === "pending" || status === "processing";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${text} ${pill}`}
    >
      <span className={`size-1.5 rounded-full bg-current ${busy ? "animate-pulse" : ""}`} />
      {label}
    </span>
  );
}
