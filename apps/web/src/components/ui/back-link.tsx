import Link from "next/link";
import { ChevronLeftIcon } from "./icons";

// 返回上一级: 是导航不是操作, 所以是链接
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group -ml-0.5 inline-flex max-w-full items-center gap-1 rounded-full text-sm text-graphite transition hover:text-ink focus-ring"
    >
      <ChevronLeftIcon className="size-3.5 shrink-0 transition-transform group-hover:-translate-x-0.5" />
      <span className="truncate">{children}</span>
    </Link>
  );
}
