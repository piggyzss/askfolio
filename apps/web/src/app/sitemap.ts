// /sitemap.xml: 告诉搜索引擎网站有哪些公开页面 (在 Google Search Console 里提交一次, 之后它自己定期来读).
// 只列不用登录的页面; 文章跟着 content/blog 自动加进来

import type { MetadataRoute } from "next";
import { listPosts } from "@/features/blog/posts";
import { routes } from "@/lib/routes";
import { SITE_URL } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await listPosts();
  const pages = [routes.home, routes.blog, routes.support, routes.privacy, routes.terms];
  return [
    ...pages.map((p) => ({ url: `${SITE_URL}${p === "/" ? "" : p}` })),
    ...posts.map((p) => ({ url: `${SITE_URL}${routes.blogPost(p.slug)}`, lastModified: p.date })),
  ];
}
