"use client";

/**
 * 设置页「记忆」: Folio 记得的事 (后端 app/modules/memory/, 设计见 docs/ideas/agent/learner-agent.md 第 2 项).
 *
 *   总开关       关了不再记、也不再用; 已有的保留 (删不删由用户决定)
 *   按类别列出   目标和背景 / 学习习惯 / 总是出错的地方; 每条标出属于哪个知识库, 能改、能忘掉
 *   现在整理     平时后台隔一段时间自动整理; 这里马上整理一次 (读上次之后的作答和提问)
 *   全部忘掉     确认弹窗
 *
 * 记忆必须让用户看得见、改得了: 这是自动记忆的前提.
 */

import { useState } from "react";
import { errorMessage } from "@askfolio/core/api";
import { formatRelative } from "@askfolio/core/format";
import type { ActionResult } from "@/lib/action-result";
import { useLocale, useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { ConfirmDialog, ConfirmSubject } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import type { Memory, MemorySettings } from "@/lib/api/client";
import {
  consolidateMemoriesAction,
  editMemoryAction,
  forgetAllMemoriesAction,
  forgetMemoryAction,
  setMemoryEnabledAction,
} from "../actions";

const KINDS = ["goal", "preference", "weak_point"] as const;

export function Memories({
  memories,
  settings,
  kbNames,
}: {
  memories: Memory[];
  settings: MemorySettings;
  kbNames: Record<string, string>;
}) {
  const dict = useT();
  const t = dict.settings.memory;
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgetting, setForgetting] = useState<Memory | "all" | null>(null);

  async function run(step: () => Promise<ActionResult>) {
    setBusy(true);
    setError(null);
    const r = await step();
    setBusy(false);
    if (!r.ok) setError(errorMessage(r.error, dict));
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label={t.switchLabel}
          value={settings.enabled === false ? "off" : "on"}
          onChange={(v) => void run(() => setMemoryEnabledAction(v === "on"))}
          options={[
            { value: "on", label: t.on },
            { value: "off", label: t.off },
          ]}
        />
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-graphite">
            {settings.last_consolidated_at
              ? t.lastUpdated(formatRelative(settings.last_consolidated_at, locale))
              : t.neverUpdated}
          </span>
          {settings.enabled !== false && (
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => void run(consolidateMemoriesAction)}>
              {busy ? t.updating : t.updateNow}
            </Button>
          )}
        </div>
      </div>
      {settings.enabled === false && <p className="text-sm text-graphite">{t.offNote}</p>}
      {error && <Alert>{error}</Alert>}

      {memories.length === 0 ? (
        <p className="text-sm text-graphite">{t.empty}</p>
      ) : (
        KINDS.map((kind) => {
          const items = memories.filter((m) => m.kind === kind);
          if (items.length === 0) return null;
          return (
            <section key={kind}>
              <h3 className="text-sm font-medium text-ink">{t.kinds[kind]}</h3>
              <ul className={`${panelClasses} mt-2 divide-y divide-line overflow-hidden`}>
                {items.map((m) => (
                  <MemoryRow key={m.id} memory={m} kbName={m.kb_id ? kbNames[m.kb_id] : t.everywhere} onForget={() => setForgetting(m)} />
                ))}
              </ul>
            </section>
          );
        })
      )}

      {memories.length > 0 && (
        <Button variant="ghost-danger" size="sm" onClick={() => setForgetting("all")}>
          {t.forgetAll}
        </Button>
      )}

      <ConfirmDialog
        open={forgetting !== null}
        onClose={() => setForgetting(null)}
        tone="danger"
        title={forgetting === "all" ? t.forgetAllTitle : t.forgetTitle}
        description={
          forgetting === "all" ? (
            t.forgetAllBody
          ) : (
            <>
              <ConfirmSubject>{forgetting?.text ?? ""}</ConfirmSubject> {t.forgetBody}
            </>
          )
        }
        action={() =>
          forgetting === "all" ? forgetAllMemoriesAction() : forgetMemoryAction((forgetting as Memory).id)
        }
      />
    </div>
  );
}

function MemoryRow({ memory, kbName, onForget }: { memory: Memory; kbName?: string; onForget: () => void }) {
  const dict = useT();
  const t = dict.settings.memory;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(memory.text);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const r = await editMemoryAction(memory.id, text.trim());
    if (r.ok) setEditing(false);
    else setError(errorMessage(r.error, dict));
  }

  return (
    <li className="px-5 py-3.5">
      {editing ? (
        <div className="flex flex-wrap gap-2">
          <Input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} aria-label={t.edit} className="min-w-0 flex-1" />
          <Button size="sm" onClick={() => void save()} disabled={!text.trim()}>
            {t.save}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
            {t.cancel}
          </Button>
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-ink">{memory.text}</span>
            {kbName && <span className="block font-mono text-xs text-graphite">{kbName}</span>}
          </span>
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
            {t.edit}
          </Button>
          <Button variant="ghost-danger" size="sm" onClick={onForget}>
            {t.forget}
          </Button>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </li>
  );
}
