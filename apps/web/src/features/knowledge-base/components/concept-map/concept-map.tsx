"use client";

/**
 * 知识点图谱页的内容 (/kb/{id}/graph, 后端 app/modules/knowledge_graph/, GraphRAG):
 *
 *   还没生成   说明 + 「生成」(只有主人)
 *   生成中     进度 (已读几节), 每 3 秒刷新一次页面
 *   生成好了   第二版 (有中心主题): MapView —— 画布 (knowledge-map.tsx) + 说明卡 (map-details.tsx)
 *              第一版 (整理失败、退回时没有主题): legacy-diagram.tsx
 *              下面是各领域的标题和摘要 (问答回答全局问题时用的就是这些)
 */

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { GraphIcon } from "@/components/ui/icons";
import { usePolling } from "@/lib/use-polling";
import { buildGraphAction } from "../../actions";
import { errorMessage } from "@askfolio/core/api";
import { type Graph, graphView, type MapMode, type MapSelection } from "@askfolio/core/concept-map";
import { areaDot, legacyColor } from "./colors";
import { KnowledgeMap, PANEL_W } from "./knowledge-map";
import { LegacyDetails, LegacyDiagram } from "./legacy-diagram";
import { MapDetails } from "./map-details";

const VIEW_KEY = "askfolio.graph-view"; // 图 / 卡片, 记在这个浏览器里

export function ConceptMap({ kbId, graph, owner }: { kbId: string; graph: Graph; owner: boolean }) {
  const dict = useT();
  const t = dict.kb.graph;
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 生成中: 每 3 秒刷新一次 (服务端重新取图谱的状态)
  usePolling(() => router.refresh(), 3000, graph.status === "building");

  async function build() {
    setBusy(true);
    setError(null);
    const r = await buildGraphAction(kbId);
    setBusy(false);
    if (!r.ok) setError(errorMessage(r.error, dict));
  }

  const buildButton = owner && graph.status !== "building" && (
    <Button variant={graph.status === "ready" ? "secondary" : "primary"} size="sm" disabled={busy} onClick={() => void build()}>
      {graph.status === "ready" ? t.rebuild : t.build}
    </Button>
  );

  // 显示什么: 规则在 @askfolio/core/concept-map 的 graphView (手机一样)
  const view = graphView(graph);
  if (view.kind === "none") {
    return (
      <div className="space-y-4">
        <EmptyState icon={<GraphIcon className="size-5" />} title={t.title} action={buildButton || undefined}>
          {view.failed ? t.failed : owner ? t.none : t.noneReader}
        </EmptyState>
        {error && <Alert>{error}</Alert>}
      </div>
    );
  }
  if (view.kind === "building") {
    return <p className="text-sm text-graphite">{t.building(graph.progress ?? null)}</p>;
  }
  if (view.kind === "empty") {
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
        <span className="font-mono text-xs text-graphite">
          {graph.topic
            ? t.mapStats(graph.communities.length, graph.concepts.filter((c) => !c.hub).length, graph.documents.length)
            : t.stats(graph.concepts.length, graph.relations.length)}
        </span>
        {buildButton}
      </div>
      {error && <Alert>{error}</Alert>}
      {graph.topic ? <MapView kbId={kbId} graph={graph} /> : <LegacyView kbId={kbId} graph={graph} />}
      {graph.communities.length > 0 && (
        <section>
          <h2 className="text-xl font-medium tracking-[-0.01em] text-ink">{t.topics}</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            {graph.communities.map((c) => (
              <li key={c.id} className={`${panelClasses} p-5`}>
                <div className="flex items-center gap-2">
                  <span className="size-3 shrink-0 rounded-full" style={{ background: graph.topic ? areaDot(c.id) : legacyColor(c.id) }} />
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

/**
 * 第二版: 图占满整行、高度接近一屏; 用法提示在画布外面. 说明卡: 宽屏浮在图的右侧 (图避开它), 窄屏放在图下面.
 * 说明卡什么时候出现: 选中了东西; 卡片模式的领域视图里常驻 (显示领域介绍).
 * 图模式的领域视图不常驻: 这一团对外的联系图上都画着, 画布要留给图 (常驻时画布太窄, 字会被缩到看不清).
 */
function MapView({ kbId, graph }: { kbId: string; graph: Graph }) {
  const dict = useT();
  const t = dict.kb.graph;
  const [selection, setSelection] = useState<MapSelection>(null);
  // 领域视图: 哪个领域在中间; null = 全图
  const [focus, setFocus] = useState<number | null>(null);
  const [mode, setMode] = useStoredMode();
  const wide = useMedia("(min-width: 1024px)");
  const panel = selection !== null || (focus !== null && mode === "cards");
  const details = <MapDetails kbId={kbId} graph={graph} selection={selection} onSelect={setSelection} focus={focus} onFocus={setFocus} />;
  return (
    <div className="space-y-4">
      <Alert tone="hint">{focus === null ? t.hintOverview : t.hintDetail}</Alert>
      <div className={`${panelClasses} relative h-[min(78vh,52rem)] min-h-[30rem] overflow-hidden`}>
        <KnowledgeMap
          graph={graph}
          selection={selection}
          onSelect={setSelection}
          focus={focus}
          onFocus={(a) => {
            setFocus(a);
            if (a === null) setSelection(null);
          }}
          mode={mode}
          onMode={setMode}
          reserve={wide && panel ? PANEL_W : 0}
          labels={{ areaConcepts: t.areaConcepts, view: t.view, viewGraph: t.viewGraph, viewCards: t.viewCards, more: t.more, docs: t.docs, back: t.back, zoomIn: t.zoomIn, zoomOut: t.zoomOut, fit: t.fit }}
        />
        {wide && panel && (
          <div key={focus ?? "none"} className="absolute top-4 right-4 max-h-[calc(100%-2rem)] w-80 animate-tab-in overflow-y-auto rounded-2xl shadow-lg">
            {details}
          </div>
        )}
      </div>
      {!wide && panel && details}
    </div>
  );
}

function LegacyView({ kbId, graph }: { kbId: string; graph: Graph }) {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
      <LegacyDiagram graph={graph} selected={selected} onSelect={setSelected} />
      <LegacyDetails kbId={kbId} graph={graph} selected={selected} />
    </div>
  );
}

/** 图 / 卡片: 记在这个浏览器里 (只是个人习惯, 取不到就用「图」) */
function useStoredMode() {
  const [mode, setMode] = useState<MapMode>("graph");
  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "cards") setMode("cards");
    } catch {}
  }, []);
  const change = (m: MapMode) => {
    setMode(m);
    try {
      localStorage.setItem(VIEW_KEY, m);
    } catch {}
  };
  return [mode, change] as const;
}

/** 媒体查询是否满足 (服务端和第一次渲染当作满足) */
function useMedia(query: string) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return on;
}
