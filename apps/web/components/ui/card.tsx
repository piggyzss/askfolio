import Link from "next/link";

const BASE = "block rounded-lg bg-surface p-5 ring-1 ring-ink/8 md:p-6";
const INTERACTIVE = "transition hover:ring-brand/50 focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:outline-none";

// 内容卡片外壳。传 href 就是可点击的卡片（Link），否则是静态容器
export function Card({ href, className = "", children }: { href?: string; className?: string; children: React.ReactNode }) {
  return href ? (
    <Link href={href} className={`group ${BASE} ${INTERACTIVE} ${className}`}>
      {children}
    </Link>
  ) : (
    <div className={`${BASE} ${className}`}>{children}</div>
  );
}
