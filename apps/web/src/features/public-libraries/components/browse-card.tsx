/**
 * 「浏览公共知识库」入口 (首页「公共知识库」一组的最下面, 单独一整行; 2026-12-02 作者定):
 * 淡天蓝底, 左边三本小书叠在一起, 标题 + 一行说明和例子, 右边白色「去看看」胶囊.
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
      className="group flex items-center gap-4 rounded-2xl bg-art-sky/30 px-5 py-4 transition-colors hover:bg-art-sky/45 focus-ring"
    >
      <span aria-hidden="true" className="flex shrink-0">
        {STACK.map((bg, i) => (
          <span key={bg} className={`grid size-9 place-items-center rounded-full border-2 border-surface text-ink ${bg} ${i ? "-ml-3" : ""}`}>
            <DocsIcon className="size-4" />
          </span>
        ))}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium text-ink">{t.browse}</span>
        <span className="block truncate text-sm text-graphite">{t.browseHint}</span>
      </span>
      {/* 看起来是次按钮 (整行已经是链接, 这里只是样子) */}
      <span className="hidden h-8 shrink-0 items-center gap-1 rounded-full border border-line-strong bg-surface pr-2.5 pl-3.5 text-sm font-medium text-ink sm:inline-flex">
        {t.browseAction}
        <ChevronRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
      <ChevronRightIcon className="size-5 text-ink sm:hidden" />
    </Link>
  );
}
