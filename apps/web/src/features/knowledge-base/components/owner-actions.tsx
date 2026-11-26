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
import { BookIcon, CodeIcon, EditIcon, GraphIcon, LinkIcon, SparkleIcon, TrashIcon } from "@/components/ui/icons";
import { ShareDialog } from "./share-dialog";
import { routes } from "@/lib/routes";
import type { KnowledgeBase } from "@/lib/api/client";
import { deleteKnowledgeBaseAction, leaveShareAction, updateKnowledgeBaseAction } from "../actions";

export function KnowledgeBaseActions({ kb }: { kb: KnowledgeBase }) {
  const [dialog, setDialog] = useState<"settings" | "delete" | "share" | null>(null);
  const close = () => setDialog(null);
  const t = useT().kb.owner;
  const tr = useT().learn.report;
  const te = useT().learn.exam;
  const tg = useT().kb.graph;
  const tc = useT().learn.coding;
  const ts = useT().kb.share;

  return (
    <div className="flex shrink-0 items-center gap-1">
      {/* 学习报告: 单独一页 (/kb/{id}/report), 桌面 App 里也是它 */}
      <Link href={routes.knowledgeBaseReport(kb.id)} aria-label={tr.open} className={buttonClasses("ghost", "sm", "px-2 sm:px-3")}>
        <SparkleIcon />
        <span className="hidden sm:inline">{tr.open}</span>
      </Link>
      {/* 知识点图谱 (GraphRAG): 单独一页 /kb/{id}/graph */}
      <Link href={routes.knowledgeBaseGraph(kb.id)} aria-label={tg.open} className={buttonClasses("ghost", "sm", "px-2 sm:px-3")}>
        <GraphIcon />
        <span className="hidden sm:inline">{tg.open}</span>
      </Link>
      {/* 编程题 (代码在沙箱里跑测试): /kb/{id}/coding */}
      <Link href={routes.knowledgeBaseCoding(kb.id)} aria-label={tc.open} className={buttonClasses("ghost", "sm", "px-2 sm:px-3")}>
        <CodeIcon />
        <span className="hidden sm:inline">{tc.open}</span>
      </Link>
      {/* 模拟卷 (按样卷出题): 单独一页 /kb/{id}/exam */}
      <Link href={routes.knowledgeBaseExams(kb.id)} aria-label={te.open} className={buttonClasses("ghost", "sm", "px-2 sm:px-3")}>
        <BookIcon />
        <span className="hidden sm:inline">{te.open}</span>
      </Link>
      <Button variant="ghost" size="sm" onClick={() => setDialog("share")} aria-label={ts.button} className="px-2 sm:px-3">
        <LinkIcon />
        <span className="hidden sm:inline">{ts.button}</span>
      </Button>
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

      <ShareDialog kbId={kb.id} open={dialog === "share"} onClose={close} />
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

/** 读者 (通过分享链接加入的人) 的操作: 退出. 退出后回首页 (这个知识库已经看不到了) */
export function ReaderActions({ kbId }: { kbId: string }) {
  const [open, setOpen] = useState(false);
  const t = useT().kb.share;
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {t.leave}
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        tone="confirm"
        title={t.leaveTitle}
        description={t.leaveBody}
        action={() => leaveShareAction(kbId)}
      />
    </>
  );
}

