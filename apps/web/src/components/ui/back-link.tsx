import Link from "next/link";
import { ChevronLeftIcon } from "./icons";

// 返回上一级: 是导航不是操作, 所以是链接.
// 它总在页面最上面: 往上收一点 (-mt-1 / md:-mt-4), 离顶栏近一些, 不用页面顶部那一整段留白
// (main 的上内边距是所有页面共用的, 首页的主视觉要它, 不能直接改小).
// 用块级的 flex + w-fit, 不用 inline-flex: 行内元素的负上边距会被所在行的行高撑住, 挪不上去
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group -mt-1 -ml-0.5 flex w-fit max-w-full items-center gap-1 rounded-full text-sm text-graphite transition hover:text-ink focus-ring md:-mt-4"
    >
      <ChevronLeftIcon className="size-3.5 shrink-0 transition-transform group-hover:-translate-x-0.5" />
      <span className="truncate">{children}</span>
    </Link>
  );
}
