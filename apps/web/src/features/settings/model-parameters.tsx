"use client";

/**
 * 设置页 "Model parameters": temperature 和回答长度上限, 免费回答和自己的 key 都生效. 改了就存.
 *
 * - temperature: 0-1 的滑块 (各家都支持的区间). 没动过 = 用模型自己的默认值, 不传.
 *   Claude 不传 (较新的模型不接受, 见 services/api/app/llm/claude.py), 用到 Claude 时在下面提示.
 * - 回答长度上限 (token): 免费回答另有平台的上限, 设得再大也只到那么多.
 */

import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { textLinkClasses } from "@/components/ui/button";
import type { LlmSettings } from "@/lib/api/client";
import { saveGenerationAction } from "./actions";
import { useAutoSave } from "./auto-save";
import { SaveNote, SettingRow } from "./setting-row";

const LENGTHS: { value: number | null; label: string }[] = [
  { value: null, label: "Default" },
  { value: 1000, label: "1K" },
  { value: 2000, label: "2K" },
  { value: 4000, label: "4K" },
  { value: 8000, label: "8K" },
  { value: 16000, label: "16K" },
];

// 滑块没动过 (用模型默认值) 时, 滑块停在哪: 只是一个起点, 不代表模型真实的默认值
const SLIDER_START = 0.7;

export function ModelParameters({ settings }: { settings: LlmSettings }) {
  // 滑块连续变化: 停下 400ms 才保存一次
  const { value, change, status } = useAutoSave(settings.generation, saveGenerationAction, 400);
  // 后端的默认值是 null, 生成的类型里是可选字段: 统一成 null = "用模型默认值"
  const temperature = value.temperature ?? null;
  const maxTokens = value.max_output_tokens ?? null;
  const ignoredBy = modelsIgnoringTemperature(settings);
  const cap = settings.free_turns.available ? settings.free_turns.max_output_tokens : null;

  return (
    <Card className="space-y-6">
      <SettingRow
        title="Temperature"
        description="Lower gives focused, repeatable answers. Higher gives more varied ones."
      >
        <div className="w-full sm:w-64">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-mono text-ink">{temperature === null ? "Model default" : temperature.toFixed(1)}</span>
            {temperature !== null && (
              <button type="button" onClick={() => change({ ...value, temperature: null })} className={`text-xs ${textLinkClasses}`}>
                Reset
              </button>
            )}
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={temperature ?? SLIDER_START}
            onChange={(e) => change({ ...value, temperature: Number(e.target.value) })}
            aria-label="Temperature"
            aria-valuetext={temperature === null ? "Model default" : temperature.toFixed(1)}
            // 还是模型默认值时滑块淡一点: 看得出 "还没设过"
            className={`mt-2 w-full accent-brand ${temperature === null ? "opacity-50" : ""}`}
          />
          <div className="mt-1 flex justify-between font-mono text-xs text-graphite">
            <span>0 focused</span>
            <span>1 varied</span>
          </div>
        </div>
      </SettingRow>
      {ignoredBy.length > 0 && (
        <p className="-mt-3 text-xs text-graphite">
          <span className="font-mono">{ignoredBy.join(", ")}</span> {ignoredBy.length === 1 ? "doesn't" : "don't"} use
          temperature and pick their own.
        </p>
      )}

      <SettingRow
        title="Max answer length"
        description={
          <>
            In tokens. Longer answers stop at this length.
            {cap && <> Free answers stop at {cap.toLocaleString("en-US")} at most.</>}
          </>
        }
      >
        <Segmented<number | null>
          label="Max answer length"
          options={LENGTHS}
          value={maxTokens}
          onChange={(max_output_tokens) => change({ ...value, max_output_tokens })}
        />
      </SettingRow>
      <SaveNote status={status} />
    </Card>
  );
}

// 会用到的模型里, 哪些收不到 temperature (免费回答的模型, 自己 key 的模型)
function modelsIgnoringTemperature({ free_turns, credential, providers }: LlmSettings): string[] {
  const names: string[] = [];
  if (free_turns.available && !free_turns.supports_temperature) names.push(free_turns.model);
  const own = providers.find((p) => p.id === credential?.provider);
  if (credential && own && !own.supports_temperature) names.push(credential.model);
  return names;
}
