/**
 * 公共库的一行 (目录页、首页「公共知识库」一组): 彩色圆角方块里一本翻开的书 + 名字 + 「312 页 · nextjs.org · MIT」,
 * 右边放调用方给的东西 (目录里是「添加 / 已添加」). 整行点开是这个库的页面.
 * 书本方块的颜色按名字轮换 (同一个库每次一样).
 */

import Link from "next/link";
import type { PublicLibrary } from "@askfolio/core/api";
import { urlHost } from "@askfolio/core/format";
import type { Dictionary } from "@askfolio/core/locales";
import { DocsIcon } from "@/components/ui/icons";
import { routes } from "@/lib/routes";

const TILES = ["bg-art-sky/40", "bg-art-lilac/40", "bg-art-mint/40", "bg-art-peach/40", "bg-cream"];

export function tileOf(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return TILES[Math.abs(h) % TILES.length];
}

export function BookTile({ name, className = "size-11" }: { name: string; className?: string }) {
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-xl text-ink ${tileOf(name)} ${className}`}>
      <DocsIcon className="size-5" />
    </span>
  );
}

export function LibraryRow({
  library,
  t,
  right,
}: {
  library: PublicLibrary;
  t: Dictionary["publicLibraries"];
  right?: React.ReactNode;
}) {
  const c = library.catalog;
  return (
    // 整行可点: 名字链接的 ::after 铺满整行; 右边的按钮抬到上面 (relative z-10)
    <li className="group relative flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-3 shadow-card transition-colors hover:border-brand/40 hover:bg-brand-wash">
      <BookTile name={library.name} />
      <div className="min-w-0 flex-1">
        <Link
          href={routes.knowledgeBase(library.id)}
          className="block truncate text-[15px] font-medium text-ink after:absolute after:inset-0 after:rounded-2xl group-hover:text-brand focus-ring"
        >
          {library.name}
        </Link>
        <p className="mt-0.5 truncate text-xs text-graphite">
          {t.pages(library.document_count)} · {urlHost(c.source_url)} · {c.license}
        </p>
      </div>
      {right && <div className="relative z-10 shrink-0">{right}</div>}
    </li>
  );
}
