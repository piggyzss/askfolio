// 首页的知识库卡片网格。「你的知识库」和「公开知识库」共用

import { VisibilityBadge } from "@/components/ui/badge";
import { CardGrid } from "@/components/ui/card";
import type { KnowledgeBase } from "@/lib/api/client";
import { formatDate } from "@/lib/format";
import { routes } from "@/lib/routes";
import { KnowledgeBaseCard } from "./card";

export function KnowledgeBaseGrid({ items }: { items: KnowledgeBase[] }) {
  return (
    <CardGrid>
      {items.map((kb) => (
        <li key={kb.id}>
          <KnowledgeBaseCard
            href={routes.knowledgeBase(kb.id)}
            title={kb.name}
            badge={<VisibilityBadge visibility={kb.visibility} />}
            description={kb.description}
            meta={formatDate(kb.created_at)}
            footer={<DocumentCount count={kb.document_count} />}
          />
        </li>
      ))}
    </CardGrid>
  );
}

// 卡片左下角：文档数是这张卡唯一的视觉落点（大号、细字重）
function DocumentCount({ count }: { count: number }) {
  return (
    <>
      <span className="block text-[1.75rem] leading-none font-light tracking-[-0.02em] text-ink">{count}</span>
      <span className="mt-1.5 block text-xs text-graphite">{count === 1 ? "document" : "documents"}</span>
    </>
  );
}
