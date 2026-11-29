// /robots.txt: 搜索引擎可以收录公开页面; 登录后的页面和接口不用来爬 (爬了也只会被转到登录页)

import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/kb/", "/settings", "/share/", "/desktop/", "/mobile/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
