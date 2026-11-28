/**
 * 展示用的格式化函数.
 *
 * 为什么固定时区: 这些函数在 Server Component 里执行, 也就是在**服务器**上跑.
 * 本地开发时服务器就是你的 Mac (东八区), 但 Vercel 的服务器是 UTC -
 * 不写 timeZone, 部署上线后所有时间都会慢 8 小时.
 */

import type { Locale } from "./i18n";

// 日期按界面语言排: 英文 Nov 6, 2026; 中文 2026年11月6日 (Intl 按 zh-CN 的习惯自己排好).
// 最后一个参数 locale 都可以不传 (默认英文): 服务端组件用 getLocale(), 客户端组件用 useLocale() 拿到再传进来
const INTL_LOCALE: Record<Locale, string> = { en: "en-US", zh: "zh-CN" };

/** 同一组选项, 每种语言建一个 Intl.DateTimeFormat (建一次, 反复用) */
function formatterFor(options: Intl.DateTimeFormatOptions): Record<Locale, Intl.DateTimeFormat> {
  const full = { timeZone: "Asia/Shanghai", ...options };
  return { en: new Intl.DateTimeFormat(INTL_LOCALE.en, full), zh: new Intl.DateTimeFormat(INTL_LOCALE.zh, full) };
}

const dateFormatter = formatterFor({
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatDate(iso: string, locale: Locale = "en"): string {
  return dateFormatter[locale].format(new Date(iso));
}

// 带年份的完整时间 (Nov 12, 2026, 23:39): 抽屉头部这种 "单独一处, 要看清是哪天哪一刻" 的地方.
// 列表里一行行的时间用 formatDate (短, 不写年份)
const fullFormatter = formatterFor({
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatFullDate(iso: string, locale: Locale = "en"): string {
  return fullFormatter[locale].format(new Date(iso));
}

// 只有年月日 (Nov 6, 2026): 知识库的创建日期. formatDate 是列表里的时间戳 (Nov 6, 14:53),
// 为了短不写年份, 也带着时刻; "什么时候建的" 只需要哪一天, 而且跨年后不写年份会看不出是哪一年
const calendarFormatter = formatterFor({
  year: "numeric",
  month: "short",
  day: "numeric",
});

export function formatCalendarDate(iso: string, locale: Locale = "en"): string {
  return calendarFormatter[locale].format(new Date(iso));
}

// 只要日期 / 只要时间: 历史记录按天分组时, 分隔线上写完整日期 (Mon, Nov 10, 2026), 每一条只写时间 (17:56)
const dayFormatter = formatterFor({
  weekday: "short",
  year: "numeric",
  month: "short",
  day: "numeric",
});
const timeFormatter = formatterFor({
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatDay(iso: string, locale: Locale = "en"): string {
  return dayFormatter[locale].format(new Date(iso));
}

export function formatTime(iso: string, locale: Locale = "en"): string {
  return timeFormatter[locale].format(new Date(iso));
}

// 只有月日 (Nov 14 / 11月14日): 学习里 "上次哪天答的", 不需要时刻和年份
const monthDayFormatter = formatterFor({ month: "short", day: "numeric" });

export function formatMonthDay(iso: string, locale: Locale = "en"): string {
  return monthDayFormatter[locale].format(new Date(iso));
}

/**
 * 相对时间 (2 days ago / 2天前, just now): 学习里 "上次停在哪". 一天以内说小时 / 分钟, 再久说天.
 * now 可以传进来 (测试, 服务端和浏览器算出同一个结果)
 */
export function formatRelative(iso: string, locale: Locale = "en", now: number = Date.now()): string {
  const rtf = relativeFormatter(locale);
  const minutes = Math.round((new Date(iso).getTime() - now) / 60000);
  if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, "hour");
  return rtf.format(Math.round(hours / 24), "day");
}

type Unit = "minute" | "hour" | "day";

/**
 * 手机 App 的 JS 引擎 (Hermes) 没有 Intl.RelativeTimeFormat: 直接 new 会崩 (2026-11-29 记忆页一打开就崩).
 * 有就用系统的 (网页); 没有就自己拼, 说法尽量和系统的一样 (昨天 / 前天, yesterday).
 */
function relativeFormatter(locale: Locale): { format: (n: number, unit: Unit) => string } {
  if (typeof Intl.RelativeTimeFormat === "function") {
    return new Intl.RelativeTimeFormat(INTL_LOCALE[locale], { numeric: "auto" });
  }
  return { format: (n, unit) => relativeFallback(n, unit, locale) };
}

const ZH_UNIT: Record<Unit, string> = { minute: "分钟", hour: "小时", day: "天" };

export function relativeFallback(n: number, unit: Unit, locale: Locale): string {
  const abs = Math.abs(n);
  if (locale === "zh") {
    if (n === 0) return unit === "day" ? "今天" : "刚刚";
    if (unit === "day" && n === -1) return "昨天";
    if (unit === "day" && n === -2) return "前天";
    if (unit === "day" && n === 1) return "明天";
    return `${abs}${ZH_UNIT[unit]}${n < 0 ? "前" : "后"}`;
  }
  if (n === 0) return unit === "day" ? "today" : "just now";
  if (unit === "day" && n === -1) return "yesterday";
  if (unit === "day" && n === 1) return "tomorrow";
  const words = `${abs} ${unit}${abs === 1 ? "" : "s"}`;
  return n < 0 ? `${words} ago` : `in ${words}`;
}

// 十进制单位 (1 KB = 1000 B, 和 macOS Finder 一致): 后端的上限 4,000,000 显示为 "4 MB", 而不是 3.8 MB
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  const [value, unit] = bytes < 1_000_000 ? [bytes / 1000, "KB"] : [bytes / 1_000_000, "MB"];
  return `${Number(value.toFixed(1))} ${unit}`;
}

export function plural(n: number, word: string): string {
  return `${n.toLocaleString("en-US")} ${pluralWord(n, word)}`;
}

/** 只要单词 (数字另外排版时用, 比如数字放大): pluralWord(2, "answer") → "answers" */
export function pluralWord(n: number, word: string): string {
  return n === 1 ? word : `${word}s`;
}

/**
 * 大数缩写: 12345 → 12.3K. token 数动辄上万, 精确到个位没有意义. 两种语言都用 K / M
 * (界面上写的是 "tokens", 中文的「1.2万」反而和旁边的英文单位不搭)
 */
const COMPACT = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
export function formatCompact(n: number): string {
  return COMPACT.format(n);
}

/** 离某个时间还有几个小时 (向上取整, 至少 1): 「10 小时后重置」. now 是毫秒 (测试里可以传) */
export function hoursUntil(iso: string, now: number = Date.now()): number {
  return Math.max(1, Math.ceil((Date.parse(iso) - now) / 3_600_000));
}

/**
 * 网址里的网站名 (去掉 www.): 从网页导入的文档写出处「来自 docs.example.org」.
 * 不用 new URL(): React Native 里的 URL 不一定实现了 hostname. 认不出来时退回整个网址
 */
export function urlHost(url: string): string {
  const m = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#]*@)?(\[[^\]]+\]|[^/?#:]+)/i.exec(url.trim());
  return m ? m[1].toLowerCase().replace(/^www\./, "") : url;
}
