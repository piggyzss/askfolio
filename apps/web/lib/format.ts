/**
 * 展示用的格式化函数。
 *
 * 为什么固定时区：这些函数在 Server Component 里执行，也就是在**服务器**上跑。
 * 本地开发时服务器就是你的 Mac（东八区），但 Vercel 的服务器是 UTC ——
 * 不写 timeZone，部署上线后所有时间都会慢 8 小时。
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

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function plural(n: number, word: string): string {
  return `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
}
