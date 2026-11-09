"use client";

/**
 * 设置页 "Answers": 回答用什么语言, 写多长. 改了就存 (auto-save.ts).
 * 后端把它们追加在系统提示词的最后 (services/api/app/services/ask.py 的 build_system_prompt).
 */

import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import type { AnswerPreferences as Prefs } from "@/lib/api/client";
import { saveAnswerAction } from "./actions";
import { useAutoSave } from "./auto-save";
import { SaveNote, SettingRow } from "./setting-row";

const LANGUAGES: { value: Prefs["language"]; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "en", label: "English" },
  { value: "zh", label: "中文" },
];

const LENGTHS: { value: Prefs["length"]; label: string; hint: string }[] = [
  { value: "concise", label: "Concise", hint: "A few sentences or a short list." },
  { value: "balanced", label: "Balanced", hint: "Covers what you asked, without padding." },
  { value: "detailed", label: "Detailed", hint: "Explains the reasoning and adds examples." },
];

export function AnswerPreferences({ initial }: { initial: Prefs }) {
  const { value, change, status } = useAutoSave(initial, saveAnswerAction);

  return (
    <Card className="space-y-6">
      <SettingRow
        title="Language"
        description={value.language === "auto" ? "Answers use the language you ask in." : "Answers always use this language."}
      >
        <Segmented
          label="Answer language"
          options={LANGUAGES}
          value={value.language}
          onChange={(language) => change({ ...value, language })}
        />
      </SettingRow>
      <SettingRow title="Length" description={LENGTHS.find((l) => l.value === value.length)?.hint}>
        <Segmented
          label="Answer length"
          options={LENGTHS}
          value={value.length}
          onChange={(length) => change({ ...value, length })}
        />
      </SettingRow>
      <SaveNote status={status} />
    </Card>
  );
}
