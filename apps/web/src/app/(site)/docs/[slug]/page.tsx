// /docs/<slug>: 一页文档, 公开页面. 左边目录 (md 以上), 右边正文, 最下面上一页 / 下一页.
// 正文里的 {{MCP_URL}} 换成这个网站连的后端地址 (本地和线上不一样)

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/markdown/markdown";
import { BackLink } from "@/components/ui/back-link";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";
import { DocsNav } from "@/features/docs/components/docs-nav";
import { fillPlaceholders, neighbors, type DocPage } from "@/features/docs/meta";
import { listDocPages } from "@/features/docs/pages";
import { MCP_URL } from "@/lib/api/client";
import { getLocale, getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { SITE_URL } from "@/lib/site";
import { panelClasses } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const pages = await listDocPages(await getLocale());
  return { pages, page: pages.find((p) => p.slug === slug) ?? null };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { page } = await load((await params).slug);
  if (!page) return {};
  const url = `${SITE_URL}${routes.docsPage(page.slug)}`;
  return {
    title: `${page.title} · Askfolio Docs`,
    description: page.description,
    alternates: { canonical: url },
    openGraph: { type: "article", url, title: page.title, description: page.description },
  };
}

export default async function Page({ params }: Props) {
  const [{ pages, page }, t] = await Promise.all([load((await params).slug), getT().then((d) => d.docs)]);
  if (!page) notFound();
  const { prev, next } = neighbors(pages, page.slug);

  return (
    <div className="md:grid md:grid-cols-[180px_1fr] md:gap-10">
      <div className="hidden md:block">
        <div className="sticky top-24">
          <DocsNav pages={pages} current={page.slug} t={t} />
        </div>
      </div>
      <article className="max-w-3xl min-w-0 animate-rise">
        <div className="md:hidden">
          <BackLink href={routes.docs}>{t.all}</BackLink>
        </div>
        {/* 正文放在一张白色卡片里 (2026-12-02 作者: 灰底上读长文太累), 上一页 / 下一页留在卡片下面 */}
        <div className={`${panelClasses} mt-5 px-6 py-8 md:mt-0 md:px-12 md:py-11`}>
          <header>
            <Eyebrow>{t.groups[page.group]}</Eyebrow>
            <h1 className="mt-3 text-3xl leading-tight font-normal tracking-[-0.025em] text-balance text-ink md:text-4xl">
              {page.title}
            </h1>
            <p className="mt-4 text-lg leading-relaxed font-light text-graphite">{page.description}</p>
          </header>
          <div className="mt-10 space-y-5 text-[17px] leading-[1.75] text-graphite">
            <Markdown text={fillPlaceholders(page.body, { MCP_URL })} variant="article" />
          </div>
          {/* 上一页 / 下一页是白卡的最后一行 (2026-12-02 作者选的方案 A): 细线隔开, 只有文字链接, 不另画白框 */}
          {(prev || next) && (
            <nav aria-label={t.navLabel} className="mt-12 grid gap-6 border-t border-line pt-6 sm:grid-cols-2">
              {prev ? <Neighbor page={prev} label={t.prev} side="prev" /> : <span />}
              {next && <Neighbor page={next} label={t.next} side="next" />}
            </nav>
          )}
        </div>
      </article>
    </div>
  );
}

function Neighbor({ page, label, side }: { page: DocPage; label: string; side: "prev" | "next" }) {
  const Icon = side === "prev" ? ChevronLeftIcon : ChevronRightIcon;
  return (
    <Link href={routes.docsPage(page.slug)} className={`group block rounded-lg focus-ring ${side === "next" ? "text-right sm:col-start-2" : ""}`}>
      <span className={`flex items-center gap-1 text-sm text-graphite ${side === "next" ? "justify-end" : ""}`}>
        {side === "prev" && <Icon className="size-3.5 transition-transform group-hover:-translate-x-0.5" />}
        {label}
        {side === "next" && <Icon className="size-3.5 transition-transform group-hover:translate-x-0.5" />}
      </span>
      <span className={`mt-1 block text-base transition-colors group-hover:text-brand ${side === "next" ? "text-brand" : "text-ink"}`}>{page.title}</span>
    </Link>
  );
}
