"use client";

/**
 * 模拟卷第一步 (/kb/{id}/exam): 选样卷 → 读格式 → 改格式 → 出卷, 出好了跳到那套卷子.
 *
 * 样卷就是这个知识库里的一份文档 (先上传). 后端只用它的格式, 不拿它出题 (exclude_doc_id).
 * 读出来的格式 (蓝图) 每一项都能改: 大题名、题型、题数、每题分值; 卷子名和时长.
 */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorMessage } from "@askfolio/core/api";
import { useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { CloseIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { ExamBlueprint } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { createExamAction, readBlueprintAction } from "../../actions";

type Kind = ExamBlueprint["parts"][number]["kind"];
const KINDS: Kind[] = ["choice", "true_false", "fill_blank", "short_answer"];

export function ExamSetup({ kbId, documents }: { kbId: string; documents: { id: string; filename: string }[] }) {
  const dict = useT();
  const t = dict.learn.exam;
  const router = useRouter();
  const [sample, setSample] = useState(documents[0]?.id ?? "");
  const [blueprint, setBlueprint] = useState<ExamBlueprint | null>(null);
  const [busy, setBusy] = useState<"read" | "write" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (documents.length === 0) return <p className="text-sm text-graphite">{t.noDocuments}</p>;

  async function read() {
    setBusy("read");
    setError(null);
    const r = await readBlueprintAction(kbId, sample);
    setBusy(null);
    if (r.ok) setBlueprint(r.data);
    else setError(errorMessage(r.error, dict));
  }

  async function write() {
    if (!blueprint) return;
    setBusy("write");
    setError(null);
    const r = await createExamAction(kbId, blueprint, sample);
    if (r.ok) router.push(routes.exam(kbId, r.data.id));
    else {
      setBusy(null);
      setError(errorMessage(r.error, dict));
    }
  }

  const setPart = (i: number, patch: Partial<ExamBlueprint["parts"][number]>) =>
    setBlueprint((b) => b && { ...b, parts: b.parts.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const questions = blueprint?.parts.reduce((n, p) => n + p.count, 0) ?? 0;
  const points = blueprint?.parts.reduce((n, p) => n + p.count * p.points, 0) ?? 0;

  return (
    <div className="space-y-5">
      <div className={`${panelClasses} p-5`}>
        <label className="text-sm text-ink" htmlFor="exam-sample">
          {t.sampleLabel}
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <div className="min-w-0 flex-1">
            <Select
              id="exam-sample"
              label={t.sampleLabel}
              value={sample}
              onChange={(v) => {
                setSample(v);
                setBlueprint(null);
              }}
              options={documents.map((d) => ({ value: d.id, label: d.filename }))}
            />
          </div>
          <Button variant={blueprint ? "secondary" : "primary"} onClick={read} disabled={busy !== null}>
            {busy === "read" ? t.reading : t.read}
          </Button>
        </div>
        <p className="mt-2.5 text-sm text-graphite">{t.sampleHint}</p>
      </div>

      {error && <Alert>{error}</Alert>}

      {blueprint && (
        <div className={`${panelClasses} space-y-5 p-5`}>
          <div>
            <h2 className="text-base font-medium text-ink">{t.blueprintTitle}</h2>
            <p className="mt-1 text-sm text-graphite">{t.blueprintHint}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
            <Field label={t.paperTitle}>
              <Input value={blueprint.title} onChange={(e) => setBlueprint({ ...blueprint, title: e.target.value })} />
            </Field>
            <Field label={t.minutes}>
              <Input
                type="number"
                min={5}
                max={240}
                value={blueprint.minutes}
                onChange={(e) => setBlueprint({ ...blueprint, minutes: clamp(e.target.value, 5, 240) })}
              />
            </Field>
          </div>

          <ol className="space-y-3">
            {blueprint.parts.map((p, i) => (
              <li key={i} className="rounded-xl border border-line p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-graphite uppercase">{t.part(i + 1)}</span>
                  {blueprint.parts.length > 1 && (
                    <IconButton
                      label={t.removePart}
                      size="sm"
                      tone="danger"
                      onClick={() => setBlueprint({ ...blueprint, parts: blueprint.parts.filter((_, j) => j !== i) })}
                    >
                      <CloseIcon />
                    </IconButton>
                  )}
                </div>
                <div className="mt-2 grid gap-3 sm:grid-cols-[1fr_11rem_6rem_6rem]">
                  <Field label={t.partTitle}>
                    <Input value={p.title} onChange={(e) => setPart(i, { title: e.target.value })} />
                  </Field>
                  <Field label={t.kind}>
                    <Select
                      label={t.kind}
                      value={p.kind}
                      onChange={(kind) => setPart(i, { kind })}
                      options={KINDS.map((k) => ({ value: k, label: t.kinds[k] }))}
                    />
                  </Field>
                  <Field label={t.count}>
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      value={p.count}
                      onChange={(e) => setPart(i, { count: clamp(e.target.value, 1, 20) })}
                    />
                  </Field>
                  <Field label={t.points}>
                    <Input
                      type="number"
                      min={0.5}
                      max={50}
                      step={0.5}
                      value={p.points}
                      onChange={(e) => setPart(i, { points: clamp(e.target.value, 0.5, 50) })}
                    />
                  </Field>
                </div>
              </li>
            ))}
          </ol>
          {(blueprint.unsupported?.length ?? 0) > 0 && (
            <p className="text-sm text-graphite">{t.unsupported(blueprint.unsupported!.join(", "))}</p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs text-graphite">{t.total(questions, points)}</span>
            <Button onClick={write} disabled={busy !== null || !blueprint.title.trim()}>
              {t.generate}
            </Button>
          </div>
          {busy === "write" && <p className="text-sm text-graphite">{t.generating}</p>}
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  // 用 label 包住输入框: 点文字聚焦, 屏幕阅读器读出名字 (Select 自己另有 label 参数)
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-graphite">{label}</span>
      {children}
    </label>
  );
}

function clamp(raw: string, min: number, max: number) {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}
