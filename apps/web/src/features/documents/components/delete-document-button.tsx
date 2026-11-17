"use client";

// 文档行末的删除按钮 (只有主人能看到). 真正的权限在后端: 访客调用一样是 404

import { useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { ConfirmDialog, ConfirmSubject } from "@/components/ui/confirm-dialog";
import { IconButton } from "@/components/ui/icon-button";
import { TrashIcon } from "@/components/ui/icons";
import { deleteDocumentAction } from "../actions";

export function DeleteDocumentButton({ kbId, docId, filename }: { kbId: string; docId: string; filename: string }) {
  const [open, setOpen] = useState(false);
  const t = useT().documents.delete;
  return (
    <>
      <IconButton
        label={t.label(filename)}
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
        title={t.title}
        description={
          <>
            <ConfirmSubject>{filename}</ConfirmSubject>
            {t.body}
          </>
        }
        action={deleteDocumentAction.bind(null, kbId, docId)}
      />
    </>
  );
}
