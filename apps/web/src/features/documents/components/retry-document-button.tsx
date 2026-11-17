"use client";

// 失败的文档行: 状态胶囊旁边的重试图标 (只有主人能看到). 点了重新排队处理;
// 等服务端回来的这一会儿, 图标转起来 (useFormStatus 读的是外面这个 form 的提交状态)

import { useFormStatus } from "react-dom";
import { useT } from "@/components/layout/locale-provider";
import { IconButton } from "@/components/ui/icon-button";
import { RetryIcon } from "@/components/ui/icons";
import { retryDocumentAction } from "../actions";

export function RetryDocumentButton({ kbId, docId, filename }: { kbId: string; docId: string; filename: string }) {
  const t = useT();
  return (
    // relative z-10: 压在 "整行可点" 的链接上面
    <form action={retryDocumentAction.bind(null, kbId, docId)} className="relative z-10 -my-1 shrink-0">
      <Spinning label={t.documents.retryLabel(filename)} />
    </form>
  );
}

function Spinning({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <IconButton type="submit" label={label} disabled={pending} size="xs">
      <RetryIcon className={`size-3.5 ${pending ? "animate-spin" : ""}`} />
    </IconButton>
  );
}
