"use client";

/**
 * 设置页 "Model parameters": temperature 和回答长度上限, 免费回答和自己的 key 都生效. 改了就存.
 *
 * - temperature: 0-1 的滑块 (各家都支持的区间). 没动过 = 用模型自己的默认值, 不传.
 *   Claude 和 OpenAI 的推理模型不传 (它们不接受, 见 services/api/app/llm/providers.py), 用到这些模型时在下面提示.
 * - 回答长度上限 (token): 免费回答另有平台的上限, 设得再大也只到那么多.
 */

import { useT } from "@/components/layout/locale-provider";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { textLinkClasses } from "@/components/ui/button";
import { OUTPUT_TOKEN_LIMITS, tokenLabel } from "@askfolio/core/settings";
import type { LlmSettings } from "@/lib/api/client";
import { saveGenerationAction } from "../actions";
import { useAutoSave } from "../hooks/auto-save";
import { SaveNote, SettingRow } from "./setting-row";

// 几档在 @askfolio/core/settings (手机一样); null = 用模型默认值, 文字在 settings.parameters.defaultLength
const LENGTHS: { value: number | null; label: string }[] = OUTPUT_TOKEN_LIMITS.map((value) => ({ value, label: tokenLabel(value) }));

// 滑块没动过 (用模型默认值) 时, 滑块停在哪: 只是一个起点, 不代表模型真实的默认值
const SLIDER_START = 0.7;

export function ModelParameters({ settings }: { settings: LlmSettings }) {
  // 滑块连续变化: 停下 400ms 才保存一次
  const { value, change, status } = useAutoSave(settings.generation, saveGenerationAction, 400);
  const t = useT().settings.parameters;
  // 后端的默认值是 null, 生成的类型里是可选字段: 统一成 null = "用模型默认值"
  const temperature = value.temperature ?? null;
  const maxTokens = value.max_output_tokens ?? null;
  const ignoredBy = modelsIgnoringTemperature(settings);
  const cap = settings.free_turns.available ? settings.free_turns.max_output_tokens : null;

  return (
    <Card className="space-y-6">
      <SettingRow
        title={t.temperature}
        description={t.temperatureDescription}
      >
        <div className="w-full sm:w-64">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-mono text-ink">{temperature === null ? t.modelDefault : temperature.toFixed(1)}</span>
            {temperature !== null && (
              <button type="button" onClick={() => change({ ...value, temperature: null })} className={`text-xs ${textLinkClasses}`}>
                {t.reset}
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
            aria-label={t.temperature}
            aria-valuetext={temperature === null ? t.modelDefault : temperature.toFixed(1)}
            // 还是模型默认值时滑块淡一点: 看得出 "还没设过"
            className={`mt-2 w-full accent-brand ${temperature === null ? "opacity-50" : ""}`}
          />
          <div className="mt-1 flex justify-between font-mono text-xs text-graphite">
            <span>{t.focused}</span>
            <span>{t.varied}</span>
          </div>
        </div>
      </SettingRow>
      {ignoredBy.length > 0 && (
        <p className="-mt-3 text-xs text-graphite">
          <span className="font-mono">{ignoredBy.join(", ")}</span> {t.ignoresTemperature(ignoredBy.length)}
        </p>
      )}

      <SettingRow
        title={t.maxLength}
        description={
          <>
            {t.maxLengthDescription}
            {cap && t.freeCap(cap)}
          </>
        }
      >
        <Segmented<number | null>
          label={t.maxLength}
          options={[{ value: null, label: t.defaultLength }, ...LENGTHS]}
          value={maxTokens}
          onChange={(max_output_tokens) => change({ ...value, max_output_tokens })}
        />
      </SettingRow>
      <SaveNote status={status} />
    </Card>
  );
}

// 会用到的模型里, 哪些收不到 temperature (免费回答的模型, 自己 key 的模型)
function modelsIgnoringTemperature({ free_turns, credential }: LlmSettings): string[] {
  const names: string[] = [];
  if (free_turns.available && !free_turns.supports_temperature) names.push(free_turns.model);
  if (credential && !credential.supports_temperature) names.push(credential.model);
  return names;
}
