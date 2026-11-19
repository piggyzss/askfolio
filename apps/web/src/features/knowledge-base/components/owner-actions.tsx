"use client";

/**
 * 主人才有的操作: 知识库标题旁的 学习报告 / Settings / Delete.
 * 这些只是入口, 真正的权限在后端 (访客调用一样是 404).
 */

import { useState } from "react";
import { KnowledgeBaseForm } from "./form";
import { useT } from "@/components/layout/locale-provider";
import Link from "next/link";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog, ConfirmSubject } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EditIcon, SparkleIcon, TrashIcon } from "@/components/ui/icons";
import { routes } from "@/lib/routes";
import type { KnowledgeBase } from "@/lib/api/client";
import { deleteKnowledgeBaseAction, updateKnowledgeBaseAction } from "../actions";

export function KnowledgeBaseActions({ kb }: { kb: KnowledgeBase }) {
  const [dialog, setDialog] = useState<"settings" | "delete" | null>(null);
  const close = () => setDialog(null);
  const t = useT().kb.owner;
  const tr = useT().learn.report;

  return (
    <div className="flex shrink-0 items-center gap-1">
      {/* 学习报告: 单独一页 (/kb/{id}/report), 桌面 App 里也是它 */}
      <Link href={routes.knowledgeBaseReport(kb.id)} aria-label={tr.open} className={buttonClasses("ghost", "sm", "px-2 sm:px-3")}>
        <SparkleIcon />
        <span className="hidden sm:inline">{tr.open}</span>
      </Link>
      <Button variant="ghost" size="sm" onClick={() => setDialog("settings")} aria-label={t.settings} className="px-2 sm:px-3">
        <EditIcon />
        <span className="hidden sm:inline">{t.settings}</span>
      </Button>
      <Button
        variant="ghost-danger"
        size="sm"
        onClick={() => setDialog("delete")}
        aria-label={t.deleteLabel}
        className="px-2 sm:px-3"
      >
        <TrashIcon />
        <span className="hidden sm:inline">{t.delete}</span>
      </Button>

      <Dialog
        open={dialog === "settings"}
        onClose={close}
        title={t.settingsTitle}
        icon={<EditIcon />}
      >
        <KnowledgeBaseForm
          action={updateKnowledgeBaseAction.bind(null, kb.id)}
          defaults={{ name: kb.name, description: kb.description, visibility: kb.visibility }}
          submitLabel={t.save}
          pendingLabel={t.saving}
          onCancel={close}
          onSuccess={close}
        />
      </Dialog>

      <ConfirmDialog
        open={dialog === "delete"}
        onClose={close}
        tone="danger"
        title={t.deleteTitle}
        description={
          <>
            <ConfirmSubject>{kb.name}</ConfirmSubject>
            {kb.document_count > 0 ? t.deleteWithDocuments(kb.document_count) : t.deleteEmpty}
          </>
        }
        action={deleteKnowledgeBaseAction.bind(null, kb.id)}
      />
    </div>
  );
}
