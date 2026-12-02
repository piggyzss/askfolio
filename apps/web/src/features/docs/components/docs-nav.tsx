// 文档站左边的目录: 按组列出所有能看的页, 当前一页铺一层淡紫底. 复用设置页的 SideNav (只在 md 以上显示;
// 窄屏的文章页顶部是「‹ 全部文档」, 回目录页挑)

import type { Dictionary } from "@askfolio/core/locales";
import { SideNav } from "@/components/ui/side-nav";
import { routes } from "@/lib/routes";
import { groupPages, type DocPage } from "../meta";

export function DocsNav({ pages, current, t }: { pages: DocPage[]; current: string; t: Dictionary["docs"] }) {
  return (
    <SideNav
      label={t.navLabel}
      current={current}
      replace={false}
      groups={groupPages(pages).map((g) => ({
        label: t.groups[g.group],
        items: g.pages.map((p) => ({ id: p.slug, label: p.nav, href: routes.docsPage(p.slug) })),
      }))}
    />
  );
}
