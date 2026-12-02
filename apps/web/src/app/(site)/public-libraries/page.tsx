// /public-libraries: 公共知识库的目录 (平台按许可证收录的开源文档). 要登录 (添加要知道是谁).
// 后端给整个目录; 搜索、标签筛选和按「关于你」排序都在浏览器里 (CatalogBrowser, 规则在 core 的 public-libraries.ts, 手机同一条).
// 功能关着 (features.public_libraries) 时 404. 每一行右边「添加 / 已添加」; 最下面「缺哪个框架？申请收录」(先走邮件).
// 规则见 docs/ideas/rag/web-docs-source.md

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { mailto } from "@askfolio/core/contact";
import { BackLink } from "@/components/ui/back-link";
import { textLinkClasses } from "@/components/ui/button";
import { CatalogBrowser } from "@/features/public-libraries/components/catalog-browser";
import { getLearnerProfile, listPublicLibraries } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { getFeatures } from "@/lib/features";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getT()).publicLibraries.title} · Askfolio` };
}

export default async function PublicLibrariesPage() {
  if (!(await getFeatures()).public_libraries) notFound();
  const [list, dict, profile] = await Promise.all([
    loadPage(listPublicLibraries(), routes.publicLibraries),
    getT(),
    // 只用来排序: 取不到就按后端的顺序
    getLearnerProfile().catch(() => null),
  ]);
  const t = dict.publicLibraries;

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

      <CatalogBrowser list={list} profile={profile} />

      <p className="mt-10 text-center text-sm text-graphite">
        {t.request}{" "}
        <a href={mailto(t.requestSubject)} className={textLinkClasses}>
          {t.requestLink}
        </a>
      </p>
    </div>
  );
}
