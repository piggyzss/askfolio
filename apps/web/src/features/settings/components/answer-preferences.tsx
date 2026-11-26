"use client";

/**
 * 设置页 "Answers": 回答用什么语言, 写多长. 改了就存 (auto-save.ts).
 * 后端把它们追加在系统提示词的最后 (services/api/app/modules/ask/services/ask.py 的 build_system_prompt).
 */

import { useT } from "@/components/layout/locale-provider";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import type { AnswerPreferences as Prefs } from "@/lib/api/client";
import { saveAnswerAction } from "../actions";
import { useAutoSave } from "../hooks/auto-save";
import { SaveNote, SettingRow } from "./setting-row";

// 选项的顺序; 文字在 settings.answerPrefs 里
const LANGUAGES: Prefs["language"][] = ["auto", "en", "zh"];
const LENGTHS: Prefs["length"][] = ["concise", "balanced", "detailed"];

export function AnswerPreferences({ initial }: { initial: Prefs }) {
  const { value, change, status } = useAutoSave(initial, saveAnswerAction);
  const t = useT().settings.answerPrefs;

  return (
    <Card className="space-y-6">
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
