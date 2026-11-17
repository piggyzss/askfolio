/**
 * 展示用的格式化函数.
 *
 * 为什么固定时区: 这些函数在 Server Component 里执行, 也就是在**服务器**上跑.
 * 本地开发时服务器就是你的 Mac (东八区), 但 Vercel 的服务器是 UTC -
 * 不写 timeZone, 部署上线后所有时间都会慢 8 小时.
 */

import { fileType } from "./file-types";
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
 * 文件类型的人话名称: 列表的小字, 文档抽屉的元信息用 (格式表在 file-types.ts).
 * Markdown / PDF / Word 是专有名词, 两种语言一样; 只有 "Plain text" 中文写成 "纯文本"
 */
export function fileTypeLabel(contentType: string, locale: "en" | "zh" = "en"): string {
  const { label } = fileType(contentType);
  return locale === "zh" && label === "Plain text" ? "纯文本" : label;
}
