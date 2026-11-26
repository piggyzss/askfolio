"use client";

/**
 * 第二版的说明卡 (宽屏浮在画布右侧, 窄屏在图下面): 回答「这个知识点在哪、和谁有关」「这两个是怎么联系起来的、出处在哪」.
 *   联系     LinkCard: A → B、为什么相连、出处 (原文里的那一句 + 哪份文档哪一节, 点了在抽屉里打开文档并标亮那一句)
 *   知识点   ConceptCard: 所属领域、名字、一句解释、出现在哪几份文档的哪一节、它的联系 (每条写另一头 + 为什么相连 + 出处)
 *   没选     AreaCard (只在领域视图): 这个领域的介绍、来自哪几份文档、它和别的领域的每一条联系 (按邻居分组, 图的文字版目录)
 * 点文档 / 出处不离开图谱页: 地址带 ?doc= 在右侧抽屉里打开 (routes.graphDocument).
 */

import Link from "next/link";
import type { ReactNode } from "react";
import { useT } from "@/components/layout/locale-provider";
import { panelClasses } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { ArrowRightIcon, CloseIcon } from "@/components/ui/icons";
import { routes } from "@/lib/routes";
import { plainQuote } from "@askfolio/core/citations";
import { areaOf, type Concept, drawn, type Graph, type MapSelection, type Relation } from "@askfolio/core/concept-map";
import { areaDot, docColor } from "./colors";

type Props = {
  kbId: string;
  graph: Graph;
  selection: MapSelection;
  onSelect: (s: MapSelection) => void;
  focus: number | null;
  onFocus: (area: number) => void;
};

const LABEL = "text-xs text-graphite";

export function MapDetails(props: Props) {
  const { graph, selection, focus, onSelect } = props;
  const t = useT().kb.graph;
  let body: ReactNode = null;
  if (selection?.kind === "link") {
    const r = graph.relations[selection.index];
    if (r) body = <LinkCard {...props} r={r} />;
  } else if (selection?.kind === "concept") {
    const c = graph.concepts.find((x) => x.id === selection.id);
    if (c) body = <ConceptCard {...props} concept={c} />;
  } else {
    const a = graph.communities.find((c) => c.id === focus);
    if (a) return <AreaCard {...props} area={a} />;
  }
  if (!body) return null;
  return (
    <div className={`${panelClasses} relative space-y-4 p-5 pr-11 text-sm`}>
      {body}
      {/* 定位放在外面这层: IconButton 外面还包着一层提示 (Tooltip), 把 absolute 写在按钮上只相对那一层, 按钮会落到卡片底部、撑出滚动条 */}
      <div className="absolute top-3 right-3">
        <IconButton label={t.close} size="sm" tip={false} onClick={() => onSelect(null)}>
          <CloseIcon />
        </IconButton>
      </div>
    </div>
  );
}

/** 名字、文档名、文档序号 (色块的颜色) 的查找 */
function lookup(graph: Graph) {
  const names = new Map(graph.concepts.map((c) => [c.id, c.name]));
  const docName = new Map(graph.documents.map((d) => [d.id, d.name]));
  const docIndex = new Map(graph.documents.map((d, i) => [d.id, i]));
  return {
    name: (id: string) => names.get(id) ?? "",
    docName: (id: string) => docName.get(id),
    docIndex: (id: string) => docIndex.get(id) ?? 0,
    areaTitle: (id: number) => graph.communities.find((c) => c.id === id)?.title,
  };
}

/** 文档的小色块 (和图上标签前面的一样) */
function DocMark({ index, className = "" }: { index: number; className?: string }) {
  return <span className={`h-2.5 w-1.5 shrink-0 rounded-sm ${className}`} style={{ background: docColor(index) }} />;
}

function LinkCard({ kbId, graph, r }: Props & { r: Relation }) {
  const t = useT().kb.graph;
  const { name, docName, docIndex } = lookup(graph);
  return (
    <>
      {/* 两头用箭头隔开, 各自一块 (名字和关系名连成一串时分不清边界); 关系名只作小字, 「为什么相连」那句才是主要的 */}
      <LinkEnds from={name(r.source)} to={name(r.target)} className="text-base font-medium text-ink" />
      {r.why && (
        <div>
          <p className={LABEL}>{t.why}</p>
          <p className="mt-1 leading-relaxed text-ink">{r.why}</p>
        </div>
      )}
      <div>
        <p className={LABEL}>{t.evidence}</p>
        <ul className="mt-2 space-y-3">
          {r.evidence.map((e) => (
            <li key={`${e.section_id}-${e.char_start}`}>
              {/* 引文和它的出处是一组: 同一条左边线, 出处那行和引文左对齐 (色块对齐第一行, 折行时不跑到中间) */}
              <div className="border-l-2 border-brand/40 pl-3">
                <blockquote className="leading-relaxed text-ink">{plainQuote(e.quote)}</blockquote>
                <Link
                  href={routes.graphDocument(kbId, e.doc_id, { from: e.char_start, to: e.char_end })}
                  replace
                  scroll={false}
                  className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-graphite hover:text-brand"
                >
                  <DocMark index={docIndex(e.doc_id)} className="mt-1" />
                  <span>
                    {docName(e.doc_id)} · {e.title} · {t.openSource}
                  </span>
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function ConceptCard({ kbId, graph, onSelect, concept }: Props & { concept: Concept }) {
  const t = useT().kb.graph;
  const { name, docName, docIndex, areaTitle } = lookup(graph);
  const links = graph.relations
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => r.kind === "link" && r.evidence.length > 0 && (r.source === concept.id || r.target === concept.id));
  return (
    <>
      <div>
        <p className={LABEL}>{areaTitle(concept.community)}</p>
        <p className="mt-0.5 text-base font-medium text-ink">{concept.name}</p>
        {concept.description && <p className="mt-1 leading-relaxed text-graphite">{concept.description}</p>}
      </div>
      {concept.mentions.length > 0 && (
        <div>
          <p className={LABEL}>{t.appearsIn}</p>
          <ul className="mt-1.5 space-y-1">
            {concept.mentions.map((m) => (
              <li key={m.section_id}>
                <Link href={routes.graphDocument(kbId, m.doc_id)} replace scroll={false} className="flex items-center gap-2 text-graphite hover:text-brand">
                  <DocMark index={docIndex(m.doc_id)} />
                  <span className="truncate">
                    {docName(m.doc_id)} · {m.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <p className={LABEL}>{t.links}</p>
        {links.length === 0 ? (
          <p className="mt-1.5 text-graphite">{t.noLinks}</p>
        ) : (
          <ul className="mt-2 space-y-4">
            {links.map(({ r, i }) => {
              // 选中的就是这个知识点, 不再写自己: 只写另一头 (和它属于哪个领域), 下面那句话说清怎么联系的
              const other = r.source === concept.id ? r.target : r.source;
              const otherArea = graph.concepts.find((c) => c.id === other)?.community;
              return (
                <li key={i}>
                  <button type="button" onClick={() => onSelect({ kind: "link", index: i })} className="group block w-full text-left">
                    <span className="flex items-baseline gap-1.5">
                      <ArrowRightIcon className="size-3.5 shrink-0 translate-y-0.5 text-brand" />
                      <span className="font-medium text-ink group-hover:text-brand">{name(other)}</span>
                      {otherArea !== undefined && otherArea !== concept.community && (
                        <span className="ml-auto shrink-0 pl-2 text-xs text-graphite">{areaTitle(otherArea)}</span>
                      )}
                    </span>
                    <span className="mt-0.5 block pl-5 leading-relaxed text-ink">{r.why ?? r.label ?? t.types[r.type]}</span>
                  </button>
                  {/* 这条联系的出处: 直接列出来, 点了在抽屉里打开文档并标亮那一句 */}
                  <ul className="mt-1 space-y-0.5 pl-5">
                    {r.evidence.map((e) => (
                      <li key={`${e.section_id}-${e.char_start}`}>
                        <Link
                          href={routes.graphDocument(kbId, e.doc_id, { from: e.char_start, to: e.char_end })}
                          replace
                          scroll={false}
                          className="flex items-start gap-1.5 text-xs leading-relaxed text-graphite hover:text-brand"
                        >
                          <DocMark index={docIndex(e.doc_id)} className="mt-1" />
                          <span className="truncate">
                            {docName(e.doc_id)} · {e.title}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

/**
 * 领域视图里没选东西: 这个领域的介绍 + 它对外的每一条联系, 按邻居领域分组 (联系多的领域在前).
 * 是图的文字版目录, 图上线多、关系名小时在这里逐条读. 点一条 = 在图上选中这条联系; 点分组标题 = 进入那个领域.
 * (原来只列「和哪些领域有联系、几条」, 作者看不懂怎么用: 和图上画的邻居重复, 又没说是什么联系)
 */
function AreaCard({ kbId, graph, onSelect, onFocus, area: a }: Props & { area: Graph["communities"][number] }) {
  const t = useT().kb.graph;
  const { name, docName, docIndex, areaTitle } = lookup(graph);
  const area = areaOf(graph);
  const docs = [...new Set(graph.concepts.filter((c) => c.community === a.id).flatMap((c) => c.mentions.map((m) => m.doc_id)))];
  const groups = new Map<number, { r: Relation; i: number }[]>();
  graph.relations.forEach((r, i) => {
    if (!drawn(r, area)) return;
    const [x, y] = [area.get(r.source)!, area.get(r.target)!];
    const other = x === a.id ? y : y === a.id ? x : undefined;
    if (other === undefined) return;
    groups.set(other, [...(groups.get(other) ?? []), { r, i }]);
  });
  const neighbors = [...groups.entries()].sort((p, q) => q[1].length - p[1].length);
  return (
    <div className={`${panelClasses} relative space-y-4 p-5 pr-11 text-sm`}>
      <div>
        <p className="flex items-center gap-2 text-base font-medium text-ink">
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: areaDot(a.id) }} />
          {a.title}
        </p>
        <p className="mt-0.5 text-xs text-graphite">{t.areaConcepts(a.size)}</p>
        {a.summary && <p className="mt-2 leading-relaxed text-graphite">{a.summary}</p>}
      </div>
      {docs.length > 0 && (
        <div>
          <p className={LABEL}>{t.docs}</p>
          <ul className="mt-1.5 space-y-1">
            {docs.map((d) => (
              <li key={d}>
                <Link href={routes.graphDocument(kbId, d)} replace scroll={false} className="flex items-center gap-2 text-graphite hover:text-brand">
                  <DocMark index={docIndex(d)} />
                  <span className="truncate">{docName(d)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {neighbors.length > 0 && (
        <div>
          <p className={LABEL}>{t.linkedAreas}</p>
          <ul className="mt-2 space-y-3">
            {neighbors.map(([id, items]) => (
              <li key={id}>
                <button type="button" onClick={() => onFocus(id)} className="flex w-full items-center gap-2 text-left font-medium text-ink hover:text-brand">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: areaDot(id) }} />
                  <span className="truncate">{areaTitle(id)}</span>
                  <span className="ml-auto shrink-0 font-mono text-xs font-normal text-graphite">{t.linkCount(items.length)}</span>
                </button>
                <ul className="mt-1.5 space-y-2 pl-4">
                  {items.map(({ r, i }) => (
                    <li key={i}>
                      <button type="button" onClick={() => onSelect({ kind: "link", index: i })} className="group text-left hover:text-brand">
                        <LinkEnds from={name(r.source)} to={name(r.target)} className="text-ink group-hover:text-brand" />
                        {r.why && <p className="text-xs leading-relaxed text-graphite">{r.why}</p>}
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** 一条联系的两头: 「A → B」, 箭头把两个名字隔开 (名字里常带括号和空格, 不隔开分不清哪是哪) */
function LinkEnds({ from, to, className = "" }: { from: string; to: string; className?: string }) {
  return (
    <span className={`inline leading-relaxed ${className}`}>
      {from}
      <ArrowRightIcon className="mx-1.5 inline size-3.5 -translate-y-px text-brand" />
      {to}
    </span>
  );
}
