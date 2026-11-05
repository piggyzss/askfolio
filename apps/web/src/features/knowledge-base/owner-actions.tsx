"use client";

/**
 * 主人才有的操作：知识库标题旁的 Settings / Delete。
 * 这些只是入口，真正的权限在后端（访客调用一样是 404）。
 */

import { useState } from "react";
import { KnowledgeBaseForm } from "./form";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { SettingsIcon, TrashIcon } from "@/components/ui/icons";
import type { KnowledgeBase } from "@/lib/api/client";
import { plural } from "@/lib/format";
import { deleteKnowledgeBaseAction, updateKnowledgeBaseAction } from "./actions";

export function KnowledgeBaseActions({ kb }: { kb: KnowledgeBase }) {
  const [dialog, setDialog] = useState<"settings" | "delete" | null>(null);
  const close = () => setDialog(null);

  return (
    <div className="flex shrink-0 items-center gap-1">
      {/* 手机上只显示图标：文字按钮会挤占标题的宽度，把标题折断 */}
      <Button variant="ghost" size="sm" onClick={() => setDialog("settings")} aria-label="Settings" className="px-2 sm:px-3">
        <SettingsIcon />
        <span className="hidden sm:inline">Settings</span>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setDialog("delete")}
        aria-label="Delete knowledge base"
        className="px-2 hover:bg-danger/8 hover:text-danger sm:px-3"
      >
        <TrashIcon />
        <span className="hidden sm:inline">Delete</span>
      </Button>

      <Dialog open={dialog === "settings"} onClose={close} title="Knowledge base settings">
        <KnowledgeBaseForm
          action={updateKnowledgeBaseAction.bind(null, kb.id)}
          defaults={{ name: kb.name, description: kb.description, visibility: kb.visibility }}
          submitLabel="Save changes"
          pendingLabel="Saving…"
          onCancel={close}
          onSuccess={close}
        />
      </Dialog>

      <ConfirmDialog
        open={dialog === "delete"}
        onClose={close}
        tone="danger"
        title="Delete knowledge base"
        description={
          <>
            <span className="text-ink">{kb.name}</span>
            {kb.document_count > 0 && <> and its {plural(kb.document_count, "document")}</>} will be deleted.
          </>
        }
        action={deleteKnowledgeBaseAction.bind(null, kb.id)}
      />
    </div>
  );
}
