/**
 * 页面里的提示框 (留在版面上, 不会自己消失; 会消失的用 Toast).
 *   danger  出错了: 加载失败, 登录失败, 操作失败
 *   info    中性说明: 比如 "你在看别人的公开知识库"
 *   hint    用法提示 (浅紫底 + 提示图标): 比如知识点图谱上方的「点一个领域……」
 */

import { InfoIcon } from "./icons";

const TONES = {
  danger: { box: "border-danger/20 bg-danger/5", title: "text-danger", body: "text-danger" },
  info: { box: "border-line bg-surface", title: "text-ink", body: "text-graphite" },
  hint: { box: "border-brand/15 bg-brand/5", title: "text-ink", body: "text-graphite" },
} as const;

export function Alert({
  tone = "danger",
  title,
  children,
  className = "",
}: {
  tone?: keyof typeof TONES;
  title?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const t = TONES[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : undefined}
      className={`rounded-2xl border px-4 py-3 text-sm ${t.box} ${tone === "hint" ? "flex items-start gap-2.5" : ""} ${className}`}
    >
      {tone === "hint" && <InfoIcon className="mt-0.5 size-4 shrink-0 text-brand" />}
      <div className="min-w-0">
        {title && <p className={`font-medium ${t.title}`}>{title}</p>}
        {children && <div className={title ? "mt-1.5 text-graphite" : t.body}>{children}</div>}
      </div>
    </div>
  );
}
