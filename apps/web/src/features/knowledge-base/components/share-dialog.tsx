"use client";

/**
 * 分享链接 (主人): 知识库标题旁「分享」打开的弹窗 (docs/ideas/account/share-link.md).
 *   还没分享  一句说明 + 「生成分享链接」
 *   在分享    链接 (只读输入框 + 复制) + 几个人加入了 + 「停止分享」(确认弹窗: 链接作废, 加入的人也看不到了)
 * 打开时现取一次 (链接和人数可能在别处变了).
 */

import { useEffect, useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog } from "@/components/ui/dialog";
import { LinkIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import type { KnowledgeBaseShare } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { errorMessage } from "@askfolio/core/api";
import { getShareAction, startShareAction, stopShareAction } from "../actions";

export function ShareDialog({ kbId, open, onClose }: { kbId: string; open: boolean; onClose: () => void }) {
  const dict = useT();
  const t = dict.kb.share;
  const [share, setShare] = useState<KnowledgeBaseShare | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);

  useEffect(() => {
    if (open) void getShareAction(kbId).then((r) => setShare(r.ok ? r.data : null));
  }, [open, kbId]);

  const url = share?.token ? `${window.location.origin}${routes.share(share.token)}` : "";

  async function create() {
    setBusy(true);
    setError(null);
    const r = await startShareAction(kbId);
    setBusy(false);
    if (r.ok) setShare(r.data);
    else setError(errorMessage(r.error, dict));
  }

  return (
    <>
      <Dialog open={open && !stopping} onClose={onClose} title={t.title} description={t.intro} icon={<LinkIcon />}>
        {share?.token ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input readOnly value={url} aria-label={t.copy} onFocus={(e) => e.currentTarget.select()} className="flex-1 font-mono text-xs" />
              <CopyButton text={url} />
            </div>
            <p className="text-sm text-graphite">{t.readers(share.readers)}</p>
            <Button variant="ghost-danger" size="sm" onClick={() => setStopping(true)}>
              {t.stop}
            </Button>
          </div>
        ) : (
          <div className="flex justify-center">
            <Button onClick={() => void create()} disabled={busy || share === null}>
              {busy ? t.creating : t.create}
            </Button>
          </div>
        )}
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      </Dialog>
      <ConfirmDialog
        open={stopping}
        onClose={() => {
          setStopping(false);
          void getShareAction(kbId).then((r) => setShare(r.ok ? r.data : null));
        }}
        tone="danger"
        title={t.stopTitle}
        description={t.stopBody}
        action={() => stopShareAction(kbId)}
      />
    </>
  );
}
