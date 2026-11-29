import type { Locale } from "@askfolio/core/i18n";

/** 文章日期 (YYYY-MM-DD) → 「November 29, 2026」/「2026年11月29日」. 按 UTC 算, 服务端和浏览器不差一天 */
export function formatPostDate(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
