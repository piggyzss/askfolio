"use client";

/**
 * 知识点图谱 (/kb/{id}/graph, 后端 app/modules/knowledge_graph/, GraphRAG):
 *
 *   还没生成   说明 + 「生成」(只有主人)
 *   生成中     进度 (已读几节), 每 3 秒刷新一次页面
 *   生成好了   左边是图 (每组一种颜色, 关系多的点大一些), 点一个概念, 右边显示它的解释、关系、出现在哪几节;
 *              下面是各组的标题和摘要 (问答回答全局问题时用的就是这些)
 *
 * 布局: 自己写的力导向 (layout): 点之间互相排斥, 有关系的像弹簧一样拉近, 同一组的往组中心靠.
 * 起点按名字算 (不用随机数), 服务端和浏览器、每次打开都画得一样. 几十到一两百个点, 一次算完, 不做动画.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { GraphIcon } from "@/components/ui/icons";
import type { KnowledgeGraph } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { buildGraphAction } from "../actions";

type Concept = KnowledgeGraph["concepts"][number];
type Relation = KnowledgeGraph["relations"][number];

// 每组一种插画色 (art-* token); 孤立的概念用灰色
const COLORS = ["lilac", "sky", "peach", "mint", "butter", "coral"].map((c) => `var(--color-art-${c})`);
const W = 720;
const H = 480;

export function ConceptMap({ kbId, graph, owner }: { kbId: string; graph: KnowledgeGraph; owner: boolean }) {
  const t = useT().kb.graph;
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  // 生成中: 每 3 秒刷新一次 (服务端重新取图谱的状态)
  useEffect(() => {
    if (graph.status !== "building") return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [graph.status, router]);

  async function build() {
    setBusy(true);
    setError(null);
    const r = await buildGraphAction(kbId);
    setBusy(false);
    if (r) setError(r.error);
  }

  const buildButton = owner && graph.status !== "building" && (
    <Button variant={graph.status === "ready" ? "secondary" : "primary"} size="sm" disabled={busy} onClick={() => void build()}>
      {graph.status === "ready" ? t.rebuild : t.build}
    </Button>
  );

  if (graph.status === "none" || (graph.status === "failed" && graph.concepts.length === 0)) {
    return (
      <div className="space-y-4">
        <EmptyState icon={<GraphIcon className="size-5" />} title={t.title} action={buildButton || undefined}>
          {graph.status === "failed" ? t.failed : owner ? t.none : t.noneReader}
        </EmptyState>
        {error && <Alert>{error}</Alert>}
      </div>
    );
  }
  if (graph.status === "building") {
    return <p className="text-sm text-graphite">{t.building(graph.progress ?? null)}</p>;
  }
  if (graph.concepts.length === 0) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-graphite">{t.empty}</p>
        {buildButton}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-xs text-graphite">{t.stats(graph.concepts.length, graph.relations.length)}</span>
        {buildButton}
      </div>
      {error && <Alert>{error}</Alert>}
      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <Diagram graph={graph} selected={selected} onSelect={setSelected} />
        <Details kbId={kbId} graph={graph} selected={selected} />
      </div>
      {graph.communities.length > 0 && (
        <section>
          <h2 className="text-xl font-medium tracking-[-0.01em] text-ink">{t.topics}</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            {graph.communities.map((c) => (
              <li key={c.id} className={`${panelClasses} p-5`}>
                <div className="flex items-center gap-2">
                  <span className="size-3 shrink-0 rounded-full" style={{ background: COLORS[c.id % COLORS.length] }} />
                  <span className="text-base font-medium text-ink">{c.title}</span>
                  <span className="ml-auto font-mono text-xs text-graphite">{t.concepts(c.size)}</span>
                </div>
                {c.summary && <p className="mt-2 text-sm leading-relaxed text-graphite">{c.summary}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Diagram({
  graph,
  selected,
  onSelect,
}: {
  graph: KnowledgeGraph;
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const pos = useMemo(() => layout(graph.concepts, graph.relations), [graph]);
  const near = useMemo(() => {
    const s = new Set<string>();
    if (selected) for (const r of graph.relations) if (r.source === selected || r.target === selected) s.add(r.source).add(r.target);
    return s;
  }, [graph.relations, selected]);

  return (
    <div className={`${panelClasses} overflow-hidden`}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="concept map">
        {graph.relations.map((r, i) => {
          const a = pos.get(r.source);
          const b = pos.get(r.target);
          if (!a || !b) return null;
          const lit = selected && (r.source === selected || r.target === selected);
          return (
            <line
              key={i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke="currentColor"
              className={lit ? "text-brand" : "text-line-strong"}
              strokeWidth={lit ? 1.8 : 1}
              strokeDasharray={r.type === "confused_with" ? "4 3" : undefined}
            />
          );
        })}
        {graph.concepts.map((c) => {
          const p = pos.get(c.id)!;
          const dim = selected && !near.has(c.id) && c.id !== selected;
          const r = 5 + Math.min(c.degree, 8) * 1.2;
          return (
            <g
              key={c.id}
              transform={`translate(${p.x},${p.y})`}
              className="cursor-pointer"
              opacity={dim ? 0.25 : 1}
              onClick={() => onSelect(selected === c.id ? null : c.id)}
            >
              <circle
                r={r}
                fill={c.community >= 0 ? COLORS[c.community % COLORS.length] : "var(--color-line-strong)"}
                stroke="currentColor"
                className={c.id === selected ? "text-ink" : "text-surface"}
                strokeWidth={1.5}
              />
              <text y={-r - 4} textAnchor="middle" className="fill-ink text-[11px]">
                {c.name.length > 18 ? `${c.name.slice(0, 17)}…` : c.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Details({ kbId, graph, selected }: { kbId: string; graph: KnowledgeGraph; selected: string | null }) {
  const t = useT().kb.graph;
  const concept = graph.concepts.find((c) => c.id === selected);
  if (!concept) return <p className="text-sm text-graphite lg:pt-2">{t.pick}</p>;
  const names = new Map(graph.concepts.map((c) => [c.id, c.name]));
  const rels = graph.relations.filter((r) => r.source === concept.id || r.target === concept.id);
  return (
    <div className={`${panelClasses} space-y-4 p-5`}>
      <div>
        <p className="text-base font-medium text-ink">{concept.name}</p>
        <p className="mt-1 text-sm leading-relaxed text-graphite">{concept.description}</p>
      </div>
      {rels.length > 0 && (
        <div>
          <p className="font-mono text-xs text-graphite uppercase">{t.relations}</p>
          <ul className="mt-1.5 space-y-1 text-sm text-ink">
            {rels.map((r, i) => (
              <li key={i}>
                {names.get(r.source)} <span className="text-graphite">{t.types[r.type]}</span> {names.get(r.target)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {concept.mentions.length > 0 && (
        <div>
          <p className="font-mono text-xs text-graphite uppercase">{t.appearsIn}</p>
          <ul className="mt-1.5 space-y-1">
            {concept.mentions.map((m) => (
              <li key={m.section_id}>
                <Link href={routes.document(kbId, m.doc_id)} className="text-sm text-graphite hover:text-brand">
                  {m.title || m.doc_id}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** 力导向布局: 起点按名字的哈希放在组中心附近, 迭代 250 次. 返回 概念 id → 坐标 */
function layout(concepts: Concept[], relations: Relation[]) {
  const groups = Math.max(1, ...concepts.map((c) => c.community + 1));
  const center = (g: number) => {
    if (g < 0) return { x: W / 2, y: H / 2 };
    const a = (2 * Math.PI * g) / groups;
    return { x: W / 2 + Math.cos(a) * W * 0.25, y: H / 2 + Math.sin(a) * H * 0.25 };
  };
  const nodes = concepts.map((c) => {
    const h = hash(c.id);
    const o = center(c.community);
    return { id: c.id, g: c.community, x: o.x + ((h % 97) - 48), y: o.y + (((h >> 7) % 97) - 48), vx: 0, vy: 0 };
  });
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const edges = relations
    .map((r) => [index.get(r.source), index.get(r.target)] as const)
    .filter((e): e is readonly [number, number] => e[0] !== undefined && e[1] !== undefined);

  for (let step = 0; step < 250; step++) {
    const cool = 1 - step / 250;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = a.x - b.x || 0.01;
        const dy = a.y - b.y || 0.01;
        const d2 = Math.max(dx * dx + dy * dy, 64);
        const f = 1800 / d2; // 互相排斥
        a.vx += (dx / Math.sqrt(d2)) * f;
        a.vy += (dy / Math.sqrt(d2)) * f;
        b.vx -= (dx / Math.sqrt(d2)) * f;
        b.vy -= (dy / Math.sqrt(d2)) * f;
      }
    }
    for (const [i, j] of edges) {
      const a = nodes[i];
      const b = nodes[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = (d - 70) * 0.02; // 弹簧: 自然长度 70
      a.vx += (dx / d) * f;
      a.vy += (dy / d) * f;
      b.vx -= (dx / d) * f;
      b.vy -= (dy / d) * f;
    }
    for (const n of nodes) {
      const o = center(n.g);
      n.vx += (o.x - n.x) * 0.01; // 往组中心靠
      n.vy += (o.y - n.y) * 0.01;
      n.x = Math.min(W - 40, Math.max(40, n.x + n.vx * cool));
      n.y = Math.min(H - 24, Math.max(28, n.y + n.vy * cool));
      n.vx *= 0.6;
      n.vy *= 0.6;
    }
  }
  return new Map(nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
