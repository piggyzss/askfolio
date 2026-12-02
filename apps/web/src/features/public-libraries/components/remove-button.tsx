"use client";

/**
 * 公共库页面头部的「从我的知识库移除」: 确认框里说清楚记录会保留, 可以勾「同时删除我的记录」.
 * 移除后回到首页 (这个库不在列表里了, 但页面还能看: 公共库谁都能浏览).
 */

import { useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, ConfirmSubject } from "@/components/ui/confirm-dialog";
import { TrashIcon } from "@/components/ui/icons";
import { removePublicLibraryAction } from "../actions";

export function RemoveButton({ kbId, name }: { kbId: string; name: string }) {
  const t = useT().publicLibraries;
  const [open, setOpen] = useState(false);
  const [erase, setErase] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} aria-label={t.remove} className="px-2 sm:px-3">
        <TrashIcon />
        <span className="hidden sm:inline">{t.remove}</span>
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => {
          setOpen(false);
          setErase(false);
        }}
        // 只是移除 (记录保留): 普通的确认, 按钮写「移除」; 勾了删除记录: 红色的「删除」
        tone={erase ? "danger" : "confirm"}
        confirmLabel={erase ? undefined : t.removeConfirm}
        title={t.removeTitle}
        description={
          <>
            <ConfirmSubject>{name}</ConfirmSubject>
            {t.removeBody}
            <label className="mt-4 flex items-start gap-2.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={erase}
                onChange={(e) => setErase(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-(--color-brand)"
              />
              {t.eraseRecords}
            </label>
          </>
        }
        action={() => removePublicLibraryAction(kbId, erase)}
      />
    </>
  );
}
