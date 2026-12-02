"use client";

/**
 * 顶栏的搜索 (2026-12-02 作者定的第一版, docs/ideas/platform/global-search.md): 只按名字和标题找, 不搜正文.
 *
 *   入口   顶栏文档图标左边: 宽屏是一个搜索样子的胶囊 (放大镜 + 「搜索」+ ⌘K), 手机上只有放大镜图标; ⌘K / Ctrl+K 也能打开
 *   弹窗   最上面搜索框 (打开就聚焦); 结果分三组: 知识库 / 文档 (文件名, 停手 200ms 再问后端) /
 *          使用说明 (文档站的页面: 布局传进来的几页, 在浏览器里直接按标题、导航名、简介筛; 文档站关着时是空的),
 *          ↑↓ 选、回车打开, 点一行也打开; 最下面一行小字说明只按标题找, 想找内容去知识库里提问
 *   打开   知识库 → 知识库页; 文档 → 知识库页上打开文档抽屉; 使用说明 → /docs/<页>
 */

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Dialog } from "@/components/ui/dialog";
import { iconButtonClasses } from "@/components/ui/icon-button";
import { DocsIcon, FileIcon, SearchIcon } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/input";
import { routes } from "@/lib/routes";
import type { SearchResults } from "@askfolio/core/api";
import { searchAction } from "../actions";

/** 文档站的一页 (标题、导航短名、一句话) */
export type HelpPage = { slug: string; title: string; nav: string; description: string };

type Row = { key: string; href: string; title: string; detail?: string; icon: React.ReactNode; badge?: string };

const EMPTY: SearchResults = { libraries: [], documents: [] };
const MAX_HELP = 5;

export function GlobalSearch({ help }: { help: HelpPage[] }) {
  const t = useT().common.search;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchResults>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const latest = useRef(0);

  // ⌘K / Ctrl+K 打开
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // 停手 200ms 再查; 只认最后一次 (慢的旧请求回来不覆盖新的)
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setHits(EMPTY);
      setBusy(false);
      return;
    }
    setBusy(true);
    const id = ++latest.current;
    const timer = setTimeout(() => {
      void searchAction(q).then((r) => {
        if (id !== latest.current) return;
        setHits(r);
        setActive(0);
        setBusy(false);
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  const needle = query.trim().toLowerCase();
  const helpHits = needle
    ? help.filter((p) => [p.title, p.nav, p.description].some((s) => s.toLowerCase().includes(needle))).slice(0, MAX_HELP)
    : [];
  const groups: { title: string; rows: Row[] }[] = [
    {
      title: t.libraries,
      rows: hits.libraries.map((l) => ({
        key: `l-${l.id}`,
        href: routes.knowledgeBase(l.id),
        title: l.name,
        icon: <DocsIcon className="size-4" />,
        badge: l.public ? t.public : undefined,
      })),
    },
    {
      title: t.documents,
      rows: hits.documents.map((d) => ({
        key: `d-${d.id}`,
        href: routes.document(d.kb_id, d.id),
        title: d.filename,
        detail: d.kb_name,
        icon: <FileIcon className="size-4" />,
      })),
    },
    {
      title: t.docs,
      rows: helpHits.map((p) => ({
        key: `p-${p.slug}`,
        href: routes.docsPage(p.slug),
        title: p.title,
        detail: p.description,
        icon: <SearchIcon className="size-4" />,
      })),
    },
  ].filter((g) => g.rows.length > 0);
  const rows = groups.flatMap((g) => g.rows);

  function close() {
    setOpen(false);
    setQuery("");
  }

  function go(row: Row) {
    close();
    router.push(row.href);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!rows.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % rows.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + rows.length) % rows.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(rows[active]);
    }
  }

  const q = query.trim();
  return (
    <>
      {/* 宽屏: 搜索样子的胶囊; 手机: 只有图标 (和旁边的文档、主题图标一样) */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.label}
        className="hidden h-9 w-56 items-center gap-2 rounded-full border border-line-strong bg-surface pr-2 pl-3 text-sm text-graphite transition-colors hover:border-graphite/40 focus-ring md:inline-flex lg:w-72"
      >
        <SearchIcon className="size-3.5" />
        <span className="flex-1 text-left">{t.button}</span>
        <kbd className="rounded-md border border-line px-1.5 font-mono text-[11px] text-graphite">⌘K</kbd>
      </button>
      <button type="button" onClick={() => setOpen(true)} aria-label={t.label} className={`${iconButtonClasses()} md:hidden`}>
        <SearchIcon />
      </button>

      <Dialog open={open} onClose={close} title={t.title} size="lg">
        <SearchField autoFocus value={query} onChange={setQuery} onKeyDown={onKeyDown} placeholder={t.placeholder} label={t.label} className="h-11 w-full" />
        <div className="mt-4 max-h-[min(24rem,55dvh)] overflow-y-auto" role="listbox" aria-label={t.label}>
          {groups.map((g) => (
            <div key={g.title} className="mb-3">
              <p className="px-2 pb-1 text-xs font-medium text-graphite">{g.title}</p>
              <ul>
                {g.rows.map((row) => {
                  const on = rows[active]?.key === row.key;
                  return (
                    <li key={row.key} role="option" aria-selected={on}>
                      <button
                        type="button"
                        onClick={() => go(row)}
                        onMouseEnter={() => setActive(rows.indexOf(row))}
                        className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left focus-ring ${on ? "bg-brand-wash" : ""}`}
                      >
                        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-canvas text-graphite">
                          {row.icon}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-sm ${on ? "text-brand" : "text-ink"}`}>{row.title}</span>
                          {row.detail && <span className="block truncate text-xs text-graphite">{row.detail}</span>}
                        </span>
                        {row.badge && <span className="shrink-0 font-mono text-[11px] text-graphite uppercase">{row.badge}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {q && !busy && rows.length === 0 && <p className="px-2 py-6 text-center text-sm text-graphite">{t.empty(q)}</p>}
          {q && busy && rows.length === 0 && <p className="px-2 py-6 text-center text-sm text-graphite">{t.searching}</p>}
        </div>
        <p className="mt-2 border-t border-line pt-3 text-xs text-graphite">{t.scope}</p>
      </Dialog>
    </>
  );
}
