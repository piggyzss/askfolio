// /blog/<slug>: 一篇文章, 公开页面. 正文是 content/blog/<slug>.md, 结尾一块下载 / 网页版入口

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/markdown/markdown";
import { BackLink } from "@/components/ui/back-link";
import { buttonClasses } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { formatPostDate } from "@/features/blog/format";
import { getPost } from "@/features/blog/posts";
import { AppStoreButton } from "@/features/home/components/landing/app-store-button";
import { getLocale, getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { SITE_URL } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post) return {};
  const url = `${SITE_URL}${routes.blogPost(post.slug)}`;
  return {
    title: `${post.title} · Askfolio`,
    description: post.description,
    alternates: { canonical: url },
    openGraph: { type: "article", url, title: post.title, description: post.description, publishedTime: post.date },
    twitter: { card: "summary", title: post.title, description: post.description },
  };
}

export default async function Page({ params }: Props) {
  const [post, t, locale] = await Promise.all([
    getPost((await params).slug),
    getT().then((d) => d.blog),
    getLocale(),
  ]);
  if (!post) notFound();

  // 给搜索引擎的结构化数据: 这是一篇文章, 什么时候发的, 谁发的
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    url: `${SITE_URL}${routes.blogPost(post.slug)}`,
    author: { "@type": "Organization", name: "Askfolio", url: SITE_URL },
    publisher: { "@type": "Organization", name: "Askfolio", url: SITE_URL },
  };

  return (
    <article className="mx-auto max-w-2xl animate-rise">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <BackLink href={routes.blog}>{t.back}</BackLink>
      <header className="mt-5">
        <p className="font-mono text-xs text-graphite">
          <time dateTime={post.date}>{formatPostDate(post.date, locale)}</time> · {t.minutes(post.minutes)}
        </p>
        <h1 className="mt-3 text-3xl leading-tight font-normal tracking-[-0.025em] text-balance text-ink md:text-4xl">
          {post.title}
        </h1>
        <p className="mt-4 text-lg leading-relaxed font-light text-graphite">{post.description}</p>
      </header>
      <div lang="en" className="mt-10 space-y-5 text-[17px] leading-[1.75] text-graphite">
        <Markdown text={post.body} variant="article" />
      </div>
      <aside className={`${panelClasses} mt-14 p-6 md:p-8`}>
        <h2 className="text-xl font-medium tracking-[-0.01em] text-ink">{t.cta.title}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-graphite">{t.cta.body}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <AppStoreButton />
          <Link href={routes.login()} className={buttonClasses("secondary", "lg")}>
            {t.cta.web}
          </Link>
        </div>
      </aside>
    </article>
  );
}
