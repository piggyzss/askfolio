/**
 * 404 页: 地址不存在, 或者页面里调用了 notFound() (知识库 / 文档不存在, 不是你的).
 * 后端对 "不存在" 和 "没权限" 都返回 404, 所以这里的文案也不区分这两种情况.
 *
 * 它必须放在 app/ 根目录 (不存在的地址只会落到这里), 不在 (site) 分组里, 所以自己套一层站点外壳.
 */

import Link from "next/link";
import { LostArt } from "@/components/illustrations/scenes";
import { SiteChrome } from "@/components/layout/site-chrome";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

export default async function NotFound() {
  const t = (await getT()).errors;
  return (
    <SiteChrome>
    <section className="mx-auto max-w-xl animate-rise pt-2 text-center md:pt-8">
      <LostArt className="mx-auto mb-6 w-56" />
      <PageHeader
        centered
        eyebrow={t.notFound.eyebrow}
        title={t.notFound.title}
        description={t.notFound.description}
      />
      <Link href={routes.home} className={`mt-8 ${buttonClasses("primary")}`}>
        {t.backHome}
      </Link>
    </section>
    </SiteChrome>
  );
}
