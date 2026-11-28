"use client";

/**
 * 设置页「偏好」最上面的「关于你」: 一张卡 (左边小贴纸卡 + 「学生 · 大学」+「主要用来：…」+ 修改), 点「修改」打开同一个对话框.
 * 和手机端 apps/mobile/src/features/about-you/card.tsx 同一个样子. 改完卡片原地更新 (对话框返回的就是新的).
 */

import type { LearnerProfile } from "@askfolio/core/api";
import { ROLES } from "@askfolio/core/learner-profile";
import { useState } from "react";
import { AboutYouDialog } from "@/components/about-you/about-you-dialog";
import { FolioFaceArt } from "@/components/illustrations/scenes";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { EditIcon } from "@/components/ui/icons";
import { saveLearnerProfileAction } from "../actions";

const STICKER = { sky: "bg-art-sky/60", butter: "bg-art-butter/60", mint: "bg-art-mint/60", lilac: "bg-art-lilac/55" } as const;

export function AboutYou({ initial }: { initial: LearnerProfile }) {
  const t = useT().learnerProfile;
  const [profile, setProfile] = useState(initial);
  const [open, setOpen] = useState(false);
  const role = ROLES.find((r) => r.key === profile.role) ?? null;
  const title = role
    ? [t.roles[role.key], profile.detail && profile.detail !== "other" ? t.details[profile.detail] : null].filter(Boolean).join(" · ")
    : t.notSet;
  const uses = profile.uses ?? [];
  const sub = uses.length ? t.usesSummary(uses.map((u) => t.purposes[u]).join(t.listSeparator)) : role ? null : t.notSetHint;

  return (
    <div className={`flex items-center gap-5 ${panelClasses} p-5`}>
      <div
        className={`relative size-16 shrink-0 -rotate-3 rounded-xl ${
          role ? `${STICKER[role.color]} shadow-composer-focus` : "bg-line/60"
        }`}
      >
        {/* 贴纸上不写字: 旁边的标题已经写着身份 */}
        {role && (
          <span className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-surface shadow-card">
            <FolioFaceArt mood="happy" className="w-3.5" />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-base font-medium text-ink">{title}</p>
        {sub && <p className="mt-1 text-sm text-graphite">{sub}</p>}
      </div>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <EditIcon className="size-3.5" />
        {t.edit}
      </Button>
      {/* key: 每次打开都从现在的选择开始 (上次改到一半取消的不留着) */}
      <AboutYouDialog key={String(open)} open={open} onClose={() => setOpen(false)} mode="edit" initial={profile} save={saveLearnerProfileAction} onSaved={setProfile} />
    </div>
  );
}
