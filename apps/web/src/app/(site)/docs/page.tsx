// /docs: 文档站的目录页, 公开页面. 按组列出每一页 (标题 + 一句话). 正文在 content/docs/<语言>/*.md,
// 写法见 docs/release/docs-site.md. 后端开关关着的功能 (比如 MCP), 对应的页不出现; 文档站整个关着 (docsSiteOpen) 时 404

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/ui/back-link";
import { Eyebrow } from "@/components/ui/eyebrow";
import { PageHeader } from "@/components/ui/page-header";
import { PageIcon } from "@/features/docs/components/page-icon";
import { groupPages } from "@/features/docs/meta";
import { listDocPages } from "@/features/docs/pages";
import { getLocale, getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { SITE_URL } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const t = (await getT()).docs;
  return {
    title: `${t.title} · Askfolio`,
    description: t.metaDescription,
    alternates: { canonical: `${SITE_URL}${routes.docs}` },
  };
}

export default async function Page() {
  const locale = await getLocale();
  const [dict, pages] = await Promise.all([getT(), listDocPages(locale)]);
  const t = dict.docs;
  const back = dict.ui.back;
  if (pages.length === 0) notFound();
  return (
    <>
      {/* 页头和设置页一样 (2026-12-02 作者: 居中的和设置页不一样, 看着割裂): 返回 → 左对齐的标题 + 一句话; 下面按组排成三列小卡片 */}
      <BackLink href={routes.home}>{back}</BackLink>
      <section className="mt-5 animate-rise">
        <PageHeader title={t.title} description={t.intro} />
      </section>
      {groupPages(pages).map((g) => (
        <section key={g.group} className="mt-12">
          {/* 组名用品牌色的等宽小标签 (Eyebrow): 以前灰字压在灰底上看不清 */}
          <Eyebrow>{t.groups[g.group]}</Eyebrow>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.pages.map((p) => (
              <li key={p.slug}>
                <Link
                  href={routes.docsPage(p.slug)}
                  className="flex h-full flex-col rounded-2xl border border-line bg-surface p-5 shadow-card transition hover:border-brand/50 hover:bg-brand-wash focus-ring"
                >
                  <PageIcon slug={p.slug} />
                  <h3 className="mt-4 text-base font-medium text-ink">{p.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-graphite">{p.description}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
