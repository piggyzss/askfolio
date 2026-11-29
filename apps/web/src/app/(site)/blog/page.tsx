// /blog: 文章列表, 公开页面 (给搜索引擎和没注册的人看). 文章在 content/blog/*.md, 写法见 docs/release/blog.md

import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { formatPostDate } from "@/features/blog/format";
import { listPosts } from "@/features/blog/posts";
import { getLocale, getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { SITE_URL } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const t = (await getT()).blog;
  return {
    title: `${t.title} · Askfolio`,
    description: t.metaDescription,
    alternates: { canonical: `${SITE_URL}${routes.blog}` },
  };
}

export default async function Page() {
  const [t, locale, posts] = await Promise.all([getT().then((d) => d.blog), getLocale(), listPosts()]);
  return (
    <div className="mx-auto max-w-2xl animate-rise">
      <PageHeader title={t.title} description={t.intro} />
      {posts.length === 0 ? (
        <p className="mt-10 text-graphite">{t.empty}</p>
      ) : (
        <ul className="mt-10 space-y-4">
          {posts.map((p) => (
            <li key={p.slug}>
              <Link
                href={routes.blogPost(p.slug)}
                className="block rounded-2xl border border-line bg-surface p-5 transition hover:border-brand/50 hover:bg-brand-wash focus-ring md:p-6"
              >
                <p className="font-mono text-xs text-graphite">
                  {formatPostDate(p.date, locale)} · {t.minutes(p.minutes)}
                </p>
                <h2 className="mt-2 text-lg font-medium tracking-[-0.01em] text-ink">{p.title}</h2>
                <p className="mt-1.5 text-[15px] leading-relaxed text-graphite">{p.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
