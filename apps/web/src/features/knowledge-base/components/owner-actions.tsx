"use client";

/**
 * 主人才有的操作: 知识库标题旁的 分享, 和「···」菜单里的 设置 / 删除.
 * 这些只是入口, 真正的权限在后端 (访客调用一样是 404).
 */

import { useState } from "react";
import { KnowledgeBaseForm } from "./form";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, ConfirmSubject } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EditIcon, LinkIcon, TrashIcon } from "@/components/ui/icons";
import { Menu } from "@/components/ui/menu";
import { ShareDialog } from "./share-dialog";
import type { KnowledgeBase } from "@/lib/api/client";
import { SHARE_LINKS_ENABLED } from "@/lib/features";
import { deleteKnowledgeBaseAction, leaveShareAction, updateKnowledgeBaseAction } from "../actions";

export function KnowledgeBaseActions({ kb }: { kb: KnowledgeBase }) {
  const [dialog, setDialog] = useState<"settings" | "delete" | "share" | null>(null);
  const close = () => setDialog(null);
  const t = useT().kb.owner;
  const ts = useT().kb.share;

  return (
    <div className="flex shrink-0 items-center gap-1">
      {/* 头部只留两个 (2026-11-26): 分享, 和「···」里的设置 / 删除.
          学习报告、知识点图谱、编程练习、模拟卷属于学习 (付费), 挪到 Learn 标签最下面的「更多练法」(features/learn/components/home/more-tools.tsx) */}
      {/* 分享链接先关掉了 (lib/features.ts 的 SHARE_LINKS_ENABLED) */}
      {SHARE_LINKS_ENABLED && (
        <Button variant="ghost" size="sm" onClick={() => setDialog("share")} aria-label={ts.button} className="px-2 sm:px-3">
          <LinkIcon />
          <span className="hidden sm:inline">{ts.button}</span>
        </Button>
      )}
      <Menu
        label={t.more}
        items={[
          { label: t.settings, icon: <EditIcon />, onSelect: () => setDialog("settings") },
          { label: t.deleteLabel, icon: <TrashIcon />, tone: "danger", onSelect: () => setDialog("delete") },
        ]}
      />

      {SHARE_LINKS_ENABLED && <ShareDialog kbId={kb.id} open={dialog === "share"} onClose={close} />}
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

