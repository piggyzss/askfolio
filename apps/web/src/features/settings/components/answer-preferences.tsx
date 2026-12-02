"use client";

/**
 * 设置页 "Answers": 回答用什么语言, 写多长. 改了就存 (auto-save.ts).
 * 回答语言: 线上先只支持英文界面, 这一项不显示 (后端开关 features.locale_switch), 回答一律用提问的语言 (后端同样处理).
 * 后端把它们追加在系统提示词的最后 (services/api/app/modules/ask/services/ask.py 的 build_system_prompt).
 */

import { ANSWER_LANGUAGES, ANSWER_LENGTHS } from "@askfolio/core/settings";
import { useT } from "@/components/layout/locale-provider";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { useFeatures } from "@/components/layout/features-provider";
import type { AnswerPreferences as Prefs } from "@/lib/api/client";
import { saveAnswerAction } from "../actions";
import { useAutoSave } from "../hooks/auto-save";
import { SaveNote, SettingRow } from "./setting-row";

// 选项的顺序; 文字在 settings.answerPrefs 里
// 几组选项在 @askfolio/core/settings (手机一样)
const LANGUAGES: readonly Prefs["language"][] = ANSWER_LANGUAGES;
const LENGTHS: readonly Prefs["length"][] = ANSWER_LENGTHS;

export function AnswerPreferences({ initial }: { initial: Prefs }) {
  const { value, change, status } = useAutoSave(initial, saveAnswerAction);
  const t = useT().settings.answerPrefs;
  const localeSwitch = useFeatures().locale_switch;

  return (
    <Card className="space-y-6">
      {localeSwitch && (
      <SettingRow
        title={t.language}
        description={value.language === "auto" ? t.languageAuto : t.languageFixed}
      >
        <Segmented
          label={t.languageLabel}
          options={LANGUAGES.map((v) => ({ value: v, label: t.languages[v] }))}
          value={value.language}
          onChange={(language) => change({ ...value, language })}
        />
      </SettingRow>
      )}
      <SettingRow title={t.length} description={t.lengths[value.length].hint}>
        <Segmented
          label={t.lengthLabel}
          options={LENGTHS.map((v) => ({ value: v, ...t.lengths[v] }))}
          value={value.length}
          onChange={(length) => change({ ...value, length })}
        />
      </SettingRow>
      <SaveNote status={status} />
    </Card>
  );
}
