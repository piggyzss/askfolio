import type { DocumentStatus } from "@/lib/api";

const STATUS: Record<DocumentStatus, [label: string, className: string]> = {
  pending: ["Queued", "text-warn bg-warn/10"],
  processing: ["Processing", "text-brand bg-brand/10"],
  ready: ["Ready", "text-ok bg-ok/10"],
  failed: ["Failed", "text-danger bg-danger/10"],
};

export function StatusPill({ status }: { status: DocumentStatus }) {
  const [label, className] = STATUS[status];
  const busy = status === "pending" || status === "processing";
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>
      <span className={`size-1.5 rounded-full bg-current ${busy ? "animate-pulse" : ""}`} />
      {label}
    </span>
  );
}
