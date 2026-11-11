/**
 * 展示用的格式化函数.
 *
 * 为什么固定时区: 这些函数在 Server Component 里执行, 也就是在**服务器**上跑.
 * 本地开发时服务器就是你的 Mac (东八区), 但 Vercel 的服务器是 UTC -
 * 不写 timeZone, 部署上线后所有时间都会慢 8 小时.
 */

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

// 带年份的完整时间 (Nov 12, 2026, 23:39): 抽屉头部这种 "单独一处, 要看清是哪天哪一刻" 的地方.
// 列表里一行行的时间用 formatDate (短, 不写年份)
const fullFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatFullDate(iso: string): string {
  return fullFormatter.format(new Date(iso));
}

// 只有年月日 (Nov 6, 2026): 知识库的创建日期. formatDate 是列表里的时间戳 (Nov 6, 14:53),
// 为了短不写年份, 也带着时刻; "什么时候建的" 只需要哪一天, 而且跨年后不写年份会看不出是哪一年
const calendarFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "short",
  day: "numeric",
});

export function formatCalendarDate(iso: string): string {
  return calendarFormatter.format(new Date(iso));
}

// 只要日期 / 只要时间: 历史记录按天分组时, 分隔线上写完整日期 (Mon, Nov 10, 2026), 每一条只写时间 (17:56)
const dayFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  weekday: "short",
  year: "numeric",
  month: "short",
  day: "numeric",
});
const timeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatDay(iso: string): string {
  return dayFormatter.format(new Date(iso));
}

export function formatTime(iso: string): string {
  return timeFormatter.format(new Date(iso));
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

/** 文件类型的人话名称: 列表的小字, 文档抽屉的元信息用 */
export function fileTypeLabel(contentType: string): string {
  if (contentType === "text/markdown") return "Markdown";
  if (contentType === "text/plain") return "Plain text";
  return contentType;
}
