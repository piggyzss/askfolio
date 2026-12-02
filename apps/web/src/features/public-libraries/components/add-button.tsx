"use client";

/**
 * 「添加」按钮 (目录的每一行、公共库页面的头部): 点了添加到自己的列表.
 * 到上限 (免费 3 个) 时按钮下面一句话 (统一的上限提示, core 的 limitNotice), 后端开着「升级」时带一个链接.
 * 已添加的显示绿色「✓ 已添加」.
 */

import { useState, useTransition } from "react";
import { limitNotice } from "@askfolio/core/api";
import { useFeatures } from "@/components/layout/features-provider";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { CheckIcon, PlusIcon } from "@/components/ui/icons";
import { UpgradeLink } from "@/components/ui/upgrade-link";
import { addPublicLibraryAction } from "../actions";

export function AddButton({ kbId, added, size = "sm" }: { kbId: string; added: boolean; size?: "sm" | "md" }) {
  const dict = useT();
  const t = dict.publicLibraries;
  const { upgrade_offer } = useFeatures();
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ text: string; upgrade: boolean } | null>(null);

  if (added) {
    return (
      <span className="inline-flex items-center gap-1 text-sm text-ok">
        <CheckIcon className="size-3.5" />
        {t.added}
      </span>
    );
  }
  return (
    <span className="flex flex-col items-end gap-1.5">
      <Button
        variant={size === "md" ? "primary" : "secondary"}
        size={size}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await addPublicLibraryAction(kbId);
            if (!r.ok) setError(limitNotice(r.error, dict, upgrade_offer));
          })
        }
      >
        {size === "md" && <PlusIcon />}
        {pending ? t.adding : t.add}
      </Button>
      {error && (
        <span role="alert" className="max-w-64 text-right text-xs text-danger">
          {error.text}
          {error.upgrade && <UpgradeLink />}
        </span>
      )}
    </span>
  );
}
