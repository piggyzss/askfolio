"use client";

/**
 * 目录页的搜索框 + 标签胶囊 + 列表: 都在浏览器里筛 (后端一次给完整个目录, 不多), 打字和点标签马上出结果.
 * 搜索框用组件库的 SearchField (两边圆, 和首页「你的知识库」一样); 规则在 core 的 public-libraries.ts:
 * 标签和库按「关于你」排 (相关的在前), 已添加的库始终最前.
 */

import { useMemo, useState } from "react";
import type { LearnerProfile, PublicLibraryList } from "@askfolio/core/api";
import { filterLibraries, preferredTags, rankLibraries, rankTags } from "@askfolio/core/public-libraries";
import { useT } from "@/components/layout/locale-provider";
import { SearchField } from "@/components/ui/input";
import { AddButton } from "./add-button";
import { LibraryRow } from "./library-row";

const CHIP = "inline-flex h-8 shrink-0 items-center rounded-full border px-3.5 text-[13px] font-medium transition focus-ring";

export function CatalogBrowser({ list, profile }: { list: PublicLibraryList; profile: LearnerProfile | null }) {
  const t = useT().publicLibraries;
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const preferred = useMemo(() => preferredTags(profile), [profile]);
  const tags = useMemo(() => rankTags(list.tags, preferred), [list.tags, preferred]);
  const items = useMemo(() => filterLibraries(rankLibraries(list.items, preferred), query, tag), [list.items, preferred, query, tag]);

  return (
    <>
      <SearchField value={query} onChange={setQuery} placeholder={t.searchPlaceholder} label={t.searchLabel} className="mt-6 h-11 w-full" />

      <div role="group" aria-label={t.searchLabel} className="-mx-6 mt-4 flex gap-2 overflow-x-auto px-6 pb-1 md:mx-0 md:flex-wrap md:px-0">
        {[null, ...tags].map((key) => {
          const on = key === tag;
          return (
            <button
              key={key ?? "all"}
              type="button"
              aria-pressed={on}
              onClick={() => setTag(key)}
              className={`${CHIP} ${on ? "border-ink bg-ink text-canvas" : "border-line bg-surface text-ink hover:border-line-strong"}`}
            >
              {key ? (t.tags[key] ?? key) : t.allTags}
            </button>
          );
        })}
      </div>

      {items.length ? (
        <ul className="mt-6 space-y-2.5">
          {items.map((library) => (
            <LibraryRow key={library.id} library={library} t={t} right={<AddButton kbId={library.id} added={library.added} />} />
          ))}
        </ul>
      ) : (
        <p className="mt-10 text-center text-sm text-graphite">{t.empty}</p>
      )}
    </>
  );
}
