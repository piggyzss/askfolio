/**
 * 「浏览公共知识库」入口卡 (首页「公共知识库」一组的最后, 2026-12-01 作者选的手机设计稿方案 C 的样式):
 * 淡天蓝底, 左边三本小书叠在一起, 一行例子, 右边箭头.
 */

import Link from "next/link";
import type { Dictionary } from "@askfolio/core/locales";
import { ChevronRightIcon, DocsIcon } from "@/components/ui/icons";
import { routes } from "@/lib/routes";

const STACK = ["bg-art-lilac", "bg-art-mint", "bg-art-peach"];

export function BrowseCard({ t }: { t: Dictionary["publicLibraries"] }) {
  return (
    <Link
      href={routes.publicLibraries}
      className="group flex items-center gap-3.5 rounded-2xl bg-art-sky/30 p-3 transition-colors hover:bg-art-sky/45 focus-ring"
    >
      <span aria-hidden="true" className="flex shrink-0">
        {STACK.map((bg, i) => (
          <span key={bg} className={`grid size-8 place-items-center rounded-full border-2 border-surface text-ink ${bg} ${i ? "-ml-3" : ""}`}>
            <DocsIcon className="size-3.5" />
          </span>
        ))}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium text-ink">{t.browse}</span>
        <span className="block truncate text-xs text-graphite">{t.browseHint}</span>
      </span>
      <ChevronRightIcon className="size-5 text-ink transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
