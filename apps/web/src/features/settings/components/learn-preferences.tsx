"use client";

/**
 * 设置页 Preferences → Learn: 题型 + 每轮几道题. 每个人一份, 所有知识库通用; 改了就存 (auto-save.ts).
 * 后端 PUT /me/learn-settings (services/api/app/modules/learn/repositories/preferences.py), 从下一轮开始生效.
 *
 *   题型      四张卡片 (图标 + 一句说明): 自动 (推荐, 按掌握程度安排) / 总是某一种. 一轮里仍然可以临时换
 *   每轮题数  5 / 10 / 15 / 20, 默认 10; 说明里粗估要几分钟
 *   追问      开 / 关, 默认开: 「用自己的话讲」漏了要点时先追问一次; 关了直接给出讲解 (说明跟着变)
 */

import { ROUND_LENGTHS as ROUND_LENGTHS_ALL } from "@askfolio/core/settings";
import { useT } from "@/components/layout/locale-provider";
import { Card } from "@/components/ui/card";
import { BoltIcon, CardsIcon, EditIcon, SparkleIcon } from "@/components/ui/icons";
import { optionCardClasses } from "@/components/ui/radio-cards";
import { Segmented } from "@/components/ui/segmented";
import type { LearnSettings } from "@/lib/api/client";
import type { TypePreference } from "@askfolio/core/learn";
import { useFeatures } from "@/components/layout/features-provider";
import { saveLearnSettingsAction } from "../actions";
import { useAutoSave } from "../hooks/auto-save";
import { SaveNote, SettingRow } from "./setting-row";

// 名字和说明在 locales 的 learn.questionTypes.options; 图标、图块颜色和 Learn 里各题型的一样 (features/learn/components/parts.tsx 的 MODES)
const TYPES: { value: TypePreference; tile: string; Icon: (p: { className?: string }) => React.ReactNode }[] = [
  { value: "auto", tile: "bg-brand/10 text-brand", Icon: SparkleIcon },
  { value: "quick", tile: "bg-art-lilac/30 text-ink", Icon: BoltIcon },
  { value: "explain", tile: "bg-cream text-ink", Icon: EditIcon },
  { value: "cards", tile: "bg-art-sky/35 text-ink", Icon: CardsIcon },
];

const ROUND_LENGTHS: readonly LearnSettings["round_length"][] = ROUND_LENGTHS_ALL; // 几档在 @askfolio/core/settings (手机一样)

export function LearnPreferences({ initial }: { initial: LearnSettings }) {
  const { value, change, status } = useAutoSave(initial, saveLearnSettingsAction);
  const dict = useT();
  const followUpSwitch = useFeatures().follow_up_switch;
  const t = dict.settings.learnPrefs;
  const types = dict.learn.questionTypes;

  return (
    <Card className="space-y-6">
      <div>
        <p className="text-base font-medium text-ink">{t.questionTypes}</p>
        <p className="mt-0.5 text-sm text-graphite">{t.questionTypesHint}</p>
        <div role="radiogroup" aria-label={t.questionTypes} className="mt-4 grid gap-2 sm:grid-cols-2">
          {TYPES.map(({ value: v, tile, Icon }) => {
            const on = v === value.preference;
            const { label, text } = types.options[v];
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => change({ ...value, preference: v })}
                className={`flex items-start gap-3 p-3.5 text-left ${optionCardClasses(on)}`}
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tile}`}>
                  <Icon className="size-4" />
                </span>
                <span>
                  <span className={`text-sm font-medium ${on ? "text-brand" : "text-ink"}`}>
                    {label}
                    {v === "auto" && <span className="font-normal text-graphite">{types.recommended}</span>}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-graphite">{text}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="border-t border-line pt-6">
        <SettingRow title={t.roundLength} description={t.roundLengthHint(value.round_length)}>
          <Segmented
            label={t.roundLength}
            options={ROUND_LENGTHS.map((n) => ({ value: n, label: String(n) }))}
            value={value.round_length}
            onChange={(round_length) => change({ ...value, round_length })}
          />
        </SettingRow>
      </div>
      {followUpSwitch && (
      <div className="border-t border-line pt-6">
        <SettingRow title={t.followUp} description={t.followUpHint(value.follow_up)}>
          <Segmented
            label={t.followUp}
            options={[
              { value: "on", label: t.followUpOn },
              { value: "off", label: t.followUpOff },
            ]}
            value={value.follow_up ? "on" : "off"}
            onChange={(v) => change({ ...value, follow_up: v === "on" })}
          />
        </SettingRow>
      </div>
      )}
      <SaveNote status={status} saved={t.saved} />
    </Card>
  );
}
