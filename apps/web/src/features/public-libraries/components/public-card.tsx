/**
 * 首页「公共知识库」一组里的一张卡 (2026-12-02 作者定: 用原来知识库卡片的样子, KnowledgeBaseCard):
 * 左上角是一本书的图块 (颜色按名字, 和目录页一样), 右下角同一本书的淡水印; 名字 + 来源网站;
 * 底部左边大号页数, 右边许可证.
 */

import type { PublicLibrary } from "@askfolio/core/api";
import { urlHost } from "@askfolio/core/format";
import type { Dictionary } from "@askfolio/core/locales";
import { KnowledgeBaseCard } from "@/components/cards/library-card";
import { DocsIcon } from "@/components/ui/icons";
import { routes } from "@/lib/routes";
import { tileOf } from "./library-row";

export function PublicLibraryCard({ library, t }: { library: PublicLibrary; t: Dictionary["publicLibraries"] }) {
  const n = library.document_count;
  return (
    <KnowledgeBaseCard
      href={routes.knowledgeBase(library.id)}
      title={library.name}
      description={urlHost(library.catalog.source_url)}
      docs={n}
      art={{
        tile: <DocsIcon className="size-6 text-ink" />,
        watermark: <DocsIcon className="w-full text-graphite" />,
        tileClass: tileOf(library.name),
      }}
      footer={
        <span className="flex items-baseline gap-1.5 text-sm text-graphite">
          <span className="text-xl leading-none font-medium tracking-[-0.01em] text-ink/70 tabular-nums">{n}</span>
          {t.pagesWord(n)}
        </span>
      }
      // 只写许可证: 这一组的标题已经说了是公共知识库; 加上「PUBLIC ·」在悬停时会和左边的页数挤在一起
      meta={library.catalog.license}
    />
  );
}
