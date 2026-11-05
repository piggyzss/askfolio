import type { DocumentStatus } from "@/lib/api/client";

// 浅底 + 同色细边框：比纯色块更轻，和全站的「1px 边框」语言一致
const STATUS: Record<DocumentStatus, [label: string, className: string]> = {
  pending: ["Queued", "text-warn bg-warn/8 border-warn/20"],
  processing: ["Processing", "text-brand bg-brand/8 border-brand/20"],
  ready: ["Ready", "text-ok bg-ok/8 border-ok/20"],
  failed: ["Failed", "text-danger bg-danger/8 border-danger/20"],
};

export function StatusPill({ status }: { status: DocumentStatus }) {
  const [label, className] = STATUS[status];
  const busy = status === "pending" || status === "processing";
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${className}`}>
      <span className={`size-1.5 rounded-full bg-current ${busy ? "animate-pulse" : ""}`} />
      {label}
    </span>
  );
}
