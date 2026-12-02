// /docs: 文档站的目录页, 公开页面. 按组列出每一页 (标题 + 一句话). 正文在 content/docs/<语言>/*.md,
// 写法见 docs/release/docs-site.md. 后端开关关着的功能 (比如 MCP), 对应的页不出现; 文档站整个关着 (docsSiteOpen) 时 404

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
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
  const [t, pages] = await Promise.all([getT().then((d) => d.docs), listDocPages(locale)]);
  if (pages.length === 0) notFound();
  return (
    <div className="mx-auto max-w-2xl animate-rise">
      <PageHeader title={t.title} description={t.intro} />
      {groupPages(pages).map((g) => (
        <section key={g.group} className="mt-10">
          <h2 className="font-mono text-xs tracking-[0.08em] text-graphite/80 uppercase">{t.groups[g.group]}</h2>
          <ul className="mt-3 space-y-3">
            {g.pages.map((p) => (
              <li key={p.slug}>
                <Link
                  href={routes.docsPage(p.slug)}
                  className="block rounded-2xl border border-line bg-surface p-5 transition hover:border-brand/50 hover:bg-brand-wash focus-ring"
                >
                  <h3 className="text-lg font-medium tracking-[-0.01em] text-ink">{p.title}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-graphite">{p.description}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
