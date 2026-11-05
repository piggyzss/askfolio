"use client";

// 文档行末的删除按钮（只有主人能看到）。真正的权限在后端：访客调用一样是 404

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { IconButton } from "@/components/ui/icon-button";
import { TrashIcon } from "@/components/ui/icons";
import { deleteDocumentAction } from "./actions";

export function DeleteDocumentButton({ kbId, docId, filename }: { kbId: string; docId: string; filename: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* 桌面上悬停整行才出现（不和状态胶囊抢注意力）；触屏设备没有悬停，一直显示 */}
      <IconButton
        label={`Delete ${filename}`}
        tone="danger"
        onClick={() => setOpen(true)}
        className="md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
      >
        <TrashIcon />
      </IconButton>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        tone="danger"
        title="Delete document"
        description={
          <>
            <span className="text-ink">{filename}</span> will be removed from this knowledge base.
          </>
        }
        action={deleteDocumentAction.bind(null, kbId, docId)}
      />
    </>
  );
}
