// 首页的知识库卡片网格. "你的知识库" 和 "公开知识库" 共用

import { VisibilityBadge } from "@/components/ui/badge";
import { CardGrid } from "@/components/ui/card";
import type { KnowledgeBase } from "@/lib/api/client";
import { formatDate, pluralWord } from "@/lib/format";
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
            badges={<VisibilityBadge visibility={kb.visibility} />}
            description={kb.description}
            meta={formatDate(kb.created_at)}
            footer={<DocumentCount count={kb.document_count} />}
            docs={kb.document_count}
          />
        </li>
      ))}
    </CardGrid>
  );
}

function DocumentCount({ count }: { count: number }) {
  return (
    <span className="flex items-baseline gap-1.5 text-sm text-graphite">
      <span className="text-xl leading-none font-medium tracking-[-0.01em] text-ink/70 tabular-nums">{count}</span>
      {pluralWord(count, "document")}
    </span>
  );
}
