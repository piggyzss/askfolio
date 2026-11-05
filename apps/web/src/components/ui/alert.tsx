/**
 * 页面里的提示框（留在版面上，不会自己消失；会消失的用 Toast）。
 *   danger  出错了：加载失败、登录失败、操作失败
 *   info    中性说明：比如「你在看别人的公开知识库」
 * 有 title 时 title 用对应颜色、正文用灰色；没有 title 时整段就是正文。
 */

const TONES = {
  danger: { box: "border-danger/20 bg-danger/5", title: "text-danger", body: "text-danger" },
  info: { box: "border-line bg-surface", title: "text-ink", body: "text-graphite" },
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
    <div role={tone === "danger" ? "alert" : undefined} className={`rounded-xl border px-4 py-3 text-sm ${t.box} ${className}`}>
      {title && <p className={`font-medium ${t.title}`}>{title}</p>}
      {children && <div className={title ? "mt-1.5 text-graphite" : t.body}>{children}</div>}
    </div>
  );
}
