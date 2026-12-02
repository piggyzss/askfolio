// /public-libraries: 公共知识库的目录 (平台按许可证收录的开源文档). 要登录 (添加要知道是谁).
// 搜索 (?q=) 和标签 (?tag=) 都在地址里: 普通的 GET 表单和链接, 不用客户端状态, 能分享、能后退.
// 后端给整个目录, 在这里按 core 的 filterLibraries 筛 (手机同一条规则). 功能关着 (features.public_libraries) 时 404.
// 每一行右边「添加 / 已添加」; 最下面「缺哪个框架？申请收录」(先走邮件). 规则见 docs/ideas/rag/web-docs-source.md

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { mailto } from "@askfolio/core/contact";
import { filterLibraries } from "@askfolio/core/public-libraries";
import { BackLink } from "@/components/ui/back-link";
import { Input } from "@/components/ui/input";
import { SearchIcon } from "@/components/ui/icons";
import { textLinkClasses } from "@/components/ui/button";
import { AddButton } from "@/features/public-libraries/components/add-button";
import { LibraryRow } from "@/features/public-libraries/components/library-row";
import { listPublicLibraries } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { getFeatures } from "@/lib/features";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

type Props = { searchParams: Promise<{ q?: string; tag?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getT()).publicLibraries.title} · Askfolio` };
}

const CHIP = "inline-flex h-8 shrink-0 items-center rounded-full border px-3.5 text-[13px] font-medium transition focus-ring";

export default async function PublicLibrariesPage({ searchParams }: Props) {
  if (!(await getFeatures()).public_libraries) notFound();
  const { q = "", tag } = await searchParams;
  const [list, dict] = await Promise.all([loadPage(listPublicLibraries(), routes.publicLibraries), getT()]);
  const t = dict.publicLibraries;
  const items = filterLibraries(list.items, q, tag);
  const href = (next?: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (next) p.set("tag", next);
    const s = p.toString();
    return s ? `${routes.publicLibraries}?${s}` : routes.publicLibraries;
  };
  const chips: [string | undefined, string][] = [[undefined, t.allTags], ...list.tags.map((k): [string, string] => [k, t.tags[k] ?? k])];

  return (
    <div className="mx-auto max-w-3xl animate-rise">
      <BackLink href={routes.home}>{dict.kb.page.back}</BackLink>
      <header className="mt-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl leading-tight font-normal tracking-[-0.025em] text-ink md:text-4xl">{t.title}</h1>
          <p className="mt-2 text-[15px] text-graphite">{t.intro}</p>
        </div>
        <span className="text-sm text-graphite tabular-nums">{t.addedOf(list.added, list.limit)}</span>
      </header>

      <form action={routes.publicLibraries} className="relative mt-6">
        {tag && <input type="hidden" name="tag" value={tag} />}
        <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-graphite" />
        <Input type="search" name="q" defaultValue={q} aria-label={t.searchLabel} placeholder={t.searchPlaceholder} className="pl-10" />
      </form>

      <nav aria-label={t.searchLabel} className="-mx-6 mt-4 flex gap-2 overflow-x-auto px-6 pb-1 md:mx-0 md:flex-wrap md:px-0">
        {chips.map(([key, label]) => {
          const on = key === tag || (!key && !tag);
          return (
            <Link
              key={label}
              href={href(key)}
              aria-current={on ? "true" : undefined}
              className={`${CHIP} ${on ? "border-ink bg-ink text-canvas" : "border-line bg-surface text-ink hover:border-line-strong"}`}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      {items.length ? (
        <ul className="mt-6 space-y-2.5">
          {items.map((library) => (
            <LibraryRow key={library.id} library={library} t={t} right={<AddButton kbId={library.id} added={library.added} />} />
          ))}
        </ul>
      ) : (
        <p className="mt-10 text-center text-sm text-graphite">{t.empty}</p>
      )}

      <p className="mt-10 text-center text-sm text-graphite">
        {t.request}{" "}
        <a href={mailto(t.requestSubject)} className={textLinkClasses}>
          {t.requestLink}
        </a>
      </p>
    </div>
  );
}
