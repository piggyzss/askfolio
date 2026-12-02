// /sitemap.xml: 告诉搜索引擎网站有哪些公开页面 (在 Google Search Console 里提交一次, 之后它自己定期来读).
// 只列不用登录的页面; 文章跟着 content/blog、文档跟着 content/docs (英文版, 开关关着的不算) 自动加进来

import type { MetadataRoute } from "next";
import { listPosts } from "@/features/blog/posts";
import { listDocPages } from "@/features/docs/pages";
import { routes } from "@/lib/routes";
import { SITE_URL } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, docs] = await Promise.all([listPosts(), listDocPages("en")]);
  // 文档站关着时 listDocPages 是空的, 目录页也不列
  const pages = [routes.home, ...(docs.length ? [routes.docs] : []), routes.blog, routes.support, routes.privacy, routes.terms];
  return [
    ...pages.map((p) => ({ url: `${SITE_URL}${p === "/" ? "" : p}` })),
    ...posts.map((p) => ({ url: `${SITE_URL}${routes.blogPost(p.slug)}`, lastModified: p.date })),
    ...docs.map((p) => ({ url: `${SITE_URL}${routes.docsPage(p.slug)}` })),
  ];
}
