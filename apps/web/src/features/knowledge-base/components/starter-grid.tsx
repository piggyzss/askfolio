"use client";

/**
 * 还没有知识库时的首页列表: 不放一个大的空框, 而是在卡片网格的位置放三张 "示例想法" 卡.
 * 点了打开新建弹窗, 名称和描述已经填好, 改一改就能建.
 *
 * 和首屏的 "New library" 按钮分工, 不重复: 按钮是从零开始 (主路径),
 * 这里是 "不知道建什么时挑一个" (辅助路径). 所以这里不再放一张 "新建" 卡.
 *
 * 卡片和真实的知识库卡片是同一个组件 (card.tsx).
 *
 * 是客户端组件: 要把 "渲染卡片" 的函数交给 NewKnowledgeBase (函数不能从服务端组件传给客户端组件).
 */

import { useT } from "@/components/layout/locale-provider";
import { Badge, Tag } from "@/components/ui/badge";
import { CardGrid } from "@/components/ui/card";
import { SparkleIcon } from "@/components/ui/icons";
import { KnowledgeBaseCard } from "@/components/cards/library-card";
import type { KnowledgeBaseFormValues } from "../utils/form-schema";
import { NewKnowledgeBase } from "./new-knowledge-base";

// 每个想法卡片底部的示例文件名; 名称和描述在文案里 (t.kb.starter.ideas, 顺序和这里一一对应)
const IDEA_FILES = [
  ["specs.md", "faq.md", "pricing.md"],
  ["paper-notes.md", "summary.txt"],
  ["week-01.md", "syllabus.txt"],
];

export function StarterGrid() {
  const t = useT().kb.starter;
  const ideas = t.ideas.map((idea, i): KnowledgeBaseFormValues & { files: string[] } => ({
    ...idea,
    visibility: "private",
    files: IDEA_FILES[i] ?? [],
  }));
  return (
    <CardGrid>
      {ideas.map(({ files, ...idea }) => (
        <li key={idea.name}>
          <NewKnowledgeBase
            signedIn
            defaults={idea}
            trigger={(open) => (
              <KnowledgeBaseCard
                onClick={open}
                title={idea.name}
                badges={<Badge icon={<SparkleIcon className="size-3 text-brand" />}>{t.badge}</Badge>}
                description={idea.description}
                docs={files.length}
                footer={
                  <span className="flex flex-wrap gap-1.5">
                    {files.map((file) => (
                      <Tag key={file}>{file}</Tag>
                    ))}
                  </span>
                }
              />
            )}
          />
        </li>
      ))}
    </CardGrid>
  );
}
