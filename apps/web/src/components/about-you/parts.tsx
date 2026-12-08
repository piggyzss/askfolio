"use client";

/**
 * 「关于你」的三种零件, 和手机端 apps/mobile/src/features/about-you/parts.tsx 同一套样子 (作者在设计稿里挑的: 身份 R3 贴纸卡, 用途 P1 胶囊):
 *   RoleCards      三张微微歪着的贴纸卡 (天蓝 / 奶油黄 / 薄荷绿), 卡上是按身份换装的 Folio (C1); 选中的颜色深一档、浮起来,
 *                  Folio 变成「哇」, 右上角盖黑色小对勾
 *   DetailPills    选了身份后展开的细分: 小胶囊, 选中淡紫底 + 品牌紫边
 *   PurposeChips   用途胶囊 (B1): 没选中白底细边 + 彩色圆形图标底; 选中整颗变成这一项自己的颜色, 图标圆底变白, 轻轻浮起.
 *                  「先认识一下你」里多选, 知识库表单里单选 (multiple)
 * 选项的键和颜色在 @askfolio/core/learner-profile, 文案在 locales 的 learnerProfile.
 */

import { DETAILS, type LearnerDetail, type LearnerRole, PURPOSES, type Purpose, ROLES } from "@askfolio/core/learner-profile";
import { useT } from "@/components/layout/locale-provider";
import { RoleFolioArt } from "@/components/illustrations/scenes";
import { AwardIcon, BookIcon, ChatIcon, CheckIcon, SearchIcon } from "@/components/ui/icons";

// Tailwind 要看到完整的类名: 颜色 → 类名写死在这里
const CARD = {
  sky: { on: "bg-art-sky/60", off: "bg-art-sky/30" },
  butter: { on: "bg-art-butter/60", off: "bg-art-butter/35" },
  mint: { on: "bg-art-mint/60", off: "bg-art-mint/30" },
  lilac: { on: "bg-art-lilac/55", off: "bg-art-lilac/30" },
} as const;
const CHIP = {
  sky: { on: "bg-art-sky/55", tile: "bg-art-sky/45" },
  butter: { on: "bg-art-butter/55", tile: "bg-art-butter/45" },
  mint: { on: "bg-art-mint/55", tile: "bg-art-mint/45" },
  lilac: { on: "bg-art-lilac/55", tile: "bg-art-lilac/45" },
} as const;
const TILT = ["-rotate-3", "rotate-2", "-rotate-[1.5deg]"];
const ICONS: Record<Purpose, (p: { className?: string }) => React.ReactNode> = {
  exam: AwardIcon,
  interview: ChatIcon,
  learn: BookIcon,
  work: SearchIcon,
};

export function RoleCards({ value, onPick }: { value: LearnerRole | null; onPick: (role: LearnerRole) => void }) {
  const t = useT().learnerProfile;
  return (
    <div role="radiogroup" aria-label={t.roleLabel} className="grid grid-cols-3 gap-3 px-1">
      {ROLES.map((r, i) => {
        const on = r.key === value;
        return (
          <button
            key={r.key}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onPick(r.key)}
            className={`relative flex h-32 items-end rounded-2xl p-3 text-left text-[15px] font-medium text-art-ink transition focus-ring ${TILT[i]} ${
              on ? `${CARD[r.color].on} -translate-y-1.5 shadow-composer-focus` : `${CARD[r.color].off} shadow-card hover:-translate-y-0.5`
            }`}
          >
            <RoleFolioArt role={r.key} color={r.color} mood={on ? "wow" : "happy"} className={`absolute top-1.5 left-2 w-[58px] transition-transform ${on ? "-rotate-6 scale-105" : ""}`} />
            {on ? (
              <span className="absolute -top-2 -right-2 grid size-[26px] place-items-center rounded-full bg-primary text-on-fill">
                <CheckIcon className="size-3.5" />
              </span>
            ) : null}
            {t.roles[r.key]}
          </button>
        );
      })}
    </div>
  );
}

export function DetailPills({ role, value, onPick }: { role: LearnerRole; value: LearnerDetail | null; onPick: (detail: LearnerDetail | null) => void }) {
  const t = useT().learnerProfile;
  return (
    <div role="radiogroup" aria-label={t.detailLabel[role]} className="flex flex-wrap gap-2">
      {DETAILS[role].map((d) => {
        const on = d === value;
        return (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onPick(on ? null : d)}
            className={`inline-flex h-8 items-center rounded-full border px-3.5 text-sm transition focus-ring ${
              on ? "border-brand bg-brand-wash font-medium text-brand" : "border-line bg-surface text-ink hover:border-line-strong"
            }`}
          >
            {t.details[d]}
          </button>
        );
      })}
    </div>
  );
}

export function PurposeChips({ value, onToggle, multiple }: { value: readonly Purpose[]; onToggle: (purpose: Purpose) => void; multiple: boolean }) {
  const t = useT().learnerProfile;
  return (
    <div role={multiple ? "group" : "radiogroup"} aria-label={t.usesLabel} className="flex flex-wrap gap-2">
      {PURPOSES.map((p) => {
        const on = value.includes(p.key);
        const Icon = ICONS[p.key];
        return (
          <button
            key={p.key}
            type="button"
            role={multiple ? "checkbox" : "radio"}
            aria-checked={on}
            onClick={() => onToggle(p.key)}
            className={`inline-flex h-10 items-center gap-2 rounded-full border pr-3.5 pl-1.5 text-[15px] transition focus-ring ${
              on ? `border-transparent ${CHIP[p.color].on} font-medium text-art-ink shadow-card` : "border-line bg-surface text-ink hover:border-line-strong"
            }`}
          >
            <span className={`grid size-[30px] place-items-center rounded-full text-art-ink ${on ? "bg-white/90" : CHIP[p.color].tile}`}>
              <Icon className="size-3.5" />
            </span>
            {t.purposes[p.key]}
          </button>
        );
      })}
    </div>
  );
}
