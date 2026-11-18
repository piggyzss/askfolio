"use client";

/**
 * 桌面 App 的左侧栏: 自己的知识库常驻在左边, 点一个就打开 (外壳是 components/layout/desktop-chrome.tsx).
 *
 *   [ 搜索知识库        ]   和网页一样的搜索框 (SearchField): 输入就筛选; ⌘K (Windows / Linux 是 Ctrl+K) 把光标放进去
 *   (文件夹) FE Knowledge    每行: 小文件夹插画 (和首页的知识库卡片同一套配色) + 名字 + "2 份文档 · 私有"
 *            2 份文档 · 私有
 *   ...
 *   ┌ 插画                 ┐ 底部的新建角: 一句话 + 主按钮 "新建知识库", 一直在那, 不随列表滚动
 *   │ 把资料放进来…        │
 *   └ [ + 新建知识库 ]     ┘
 *
 * 2026-11-18 作者从五版里定的: 列表用 "文件夹插画两行" 那版, 新建用 "底部的新建角" 那版 (见 docs/product/design-log.md).
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FolderArt, NewFolderArt } from "@/components/illustrations/scenes";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { PlusIcon } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/input";
import { routes } from "@/lib/routes";
import { paletteOf, TILE } from "./card";
import { NewKnowledgeBase } from "./new-knowledge-base";

export type NavItem = { id: string; name: string; docs: number; visibility: "private" | "public" };

export function KnowledgeBaseSidebar({ items }: { items: NavItem[] }) {
  const t = useT().common.desktop;
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLDivElement>(null);

  // ⌘K / Ctrl+K: 光标放进搜索框
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.querySelector("input")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const q = query.trim().toLowerCase();
  const shown = items.filter((kb) => kb.name.toLowerCase().includes(q));

  return (
    <nav aria-label={t.knowledgeBases} className="flex min-h-0 flex-1 flex-col p-3">
      <div ref={searchRef}>
        <SearchField value={query} onChange={setQuery} placeholder={t.search} label={t.search} />
      </div>

      <ul className="mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto">
        {shown.length === 0 && <li className="px-2.5 py-2 text-sm text-graphite">{t.noMatch}</li>}
        {shown.map((kb) => {
          const active = pathname === routes.knowledgeBase(kb.id);
          const palette = paletteOf(kb.name, kb.docs);
          return (
            <li key={kb.id}>
              <Link
                href={routes.knowledgeBase(kb.id)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-2 py-2 transition focus-ring ${active ? "bg-brand-wash-strong" : "hover:bg-brand-wash"}`}
              >
                {/* 图块和右边两行字一样高 */}
                <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${TILE[palette.folder]}`}>
                  <FolderArt count={kb.docs} color={palette.folder} folio={palette.folio} className="w-7" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm ${active ? "text-ink" : "text-ink/85"}`}>{kb.name}</span>
                  <span className="block truncate text-xs text-graphite">
                    {t.docs(kb.docs)} · {kb.visibility === "public" ? t.public : t.private}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* 新建角: 固定在侧栏底部, 不随列表滚动 */}
      <div className="mt-3 rounded-2xl bg-brand-wash p-4 text-center">
        <NewFolderArt className="mx-auto w-24" />
        <p className="mt-2 text-xs text-graphite">{t.newHint}</p>
        <NewKnowledgeBase
          signedIn
          trigger={(open) => (
            <Button onClick={open} size="sm" className="mt-3 w-full">
              <PlusIcon className="size-3.5" />
              {t.newKnowledgeBase}
            </Button>
          )}
        />
      </div>
    </nav>
  );
}
