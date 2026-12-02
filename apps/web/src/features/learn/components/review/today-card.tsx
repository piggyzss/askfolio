"use client";

/**
 * 首页「今天」(后端 app/modules/agenda/): 今天到期多少张复习卡片、大约几分钟、后台 Agent 写的一句提醒,
 * 以及每个知识库去复习的入口. 没有到期的就不显示 (页面上不放一块空的).
 * 「刷新」: 让后台 Agent 现在把今天的三步重做一遍 (整理记忆 → 算到期 → 写提醒).
 */

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button, buttonClasses } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import type { Today } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { hasDueReviews } from "@askfolio/core/learn";
import { refreshTodayAction } from "../../actions";

export function TodayCard({ today }: { today: Today }) {
  const t = useT().learn.today;
  const [busy, setBusy] = useState(false);
  if (!hasDueReviews(today)) return null;

  return (
    <div className={`${panelClasses} p-5 md:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Eyebrow>{t.title}</Eyebrow>
          <p className="mt-2 text-xl font-medium tracking-[-0.01em] text-ink">{t.due(today.due_total, today.minutes)}</p>
          {today.message && <p className="mt-1.5 text-sm leading-relaxed text-graphite">{today.message}</p>}
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await refreshTodayAction();
            setBusy(false);
          }}
        >
          {busy ? t.refreshing : t.refresh}
        </Button>
      </div>
      <ul className="mt-4 flex flex-wrap gap-2">
        {today.by_kb.map((kb) => (
          <li key={kb.kb_id}>
            <Link href={routes.knowledgeBaseReview(kb.kb_id)} className={buttonClasses("secondary", "sm")}>
              {kb.name} · {kb.due}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
