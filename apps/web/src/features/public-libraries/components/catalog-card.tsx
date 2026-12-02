/**
 * 公共库页面上的来源卡片 (代替用户知识库里的上传入口): 「公共 · 许可证」+ 由 Askfolio 维护,
 * 来源 (点回原网站)、版本、许可证 (点到许可证原文)、更新日期, 一句「只读, 你的记录只属于你」.
 * 旧的大版本 (frozen) 上面多一条「有新版本」. 署名 (attribution) 照对方要求的写法原样显示.
 */

import Link from "next/link";
import type { CatalogInfo } from "@askfolio/core/api";
import { formatCalendarDate, urlHost } from "@askfolio/core/format";
import { Alert } from "@/components/ui/alert";
import { textLinkClasses } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { ExternalLinkIcon } from "@/components/ui/icons";
import { getLocale, getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { PublicBadge } from "./public-badge";

export async function CatalogCard({ catalog }: { catalog: CatalogInfo }) {
  const [t, locale] = await Promise.all([getT().then((d) => d.publicLibraries), getLocale()]);
  const rows: [string, React.ReactNode][] = [
    [t.source, <External key="s" href={catalog.source_url} text={urlHost(catalog.source_url)} />],
    [t.version, catalog.version],
    [t.license, <External key="l" href={catalog.license_url} text={catalog.license} />],
    [t.updated, formatCalendarDate(catalog.checked_at, locale)],
  ];
  return (
    <div className="space-y-3">
      {catalog.frozen && catalog.newer_id && (
        <Alert tone="hint">
          {t.frozen}{" "}
          <Link href={routes.knowledgeBase(catalog.newer_id)} className={textLinkClasses}>
            {t.openNewer}
          </Link>
        </Alert>
      )}
      <div className={`${panelClasses} p-5`}>
        <div className="flex flex-wrap items-center gap-2.5">
          <PublicBadge label={t.badge(catalog.license)} />
          <span className="text-sm text-graphite">{t.maintained}</span>
        </div>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-graphite">{label}</dt>
              <dd className="text-right text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        {catalog.attribution && <p className="mt-4 text-xs leading-relaxed text-graphite">{catalog.attribution}</p>}
        <p className="mt-2 text-xs leading-relaxed text-graphite">{t.readOnly}</p>
      </div>
    </div>
  );
}

function External({ href, text }: { href: string; text: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-ink hover:text-brand focus-ring">
      {text}
      <ExternalLinkIcon className="size-3.5 text-brand" />
    </a>
  );
}
