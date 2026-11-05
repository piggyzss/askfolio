"use client";

/**
 * 还没有知识库时的首页列表：不放一个大的空框，而是在卡片网格的位置放三张「示例想法」卡。
 * 点了打开新建弹窗，名称和描述已经填好，改一改就能建。
 *
 * 和首屏的蓝色「New knowledge base」按钮分工，不重复：按钮是从零开始（主路径），
 * 这里是「不知道建什么时挑一个」（辅助路径）。所以这里不再放一张「新建」卡。
 *
 * 卡片和真实的知识库卡片是同一个组件（card.tsx）：右上角是 Idea 标签而不是可见性，
 * 左下角是示例文件名而不是文档数 —— 建好之后，同一个位置就变成真的知识库卡片。
 *
 * 是客户端组件：要把「渲染卡片」的函数交给 NewKnowledgeBase（函数不能从服务端组件传给客户端组件）。
 */

import { Badge, Tag } from "@/components/ui/badge";
import { CardGrid } from "@/components/ui/card";
import { SparkleIcon } from "@/components/ui/icons";
import { KnowledgeBaseCard } from "./card";
import type { KnowledgeBaseFormValues } from "./form-schema";
import { NewKnowledgeBase } from "./new-knowledge-base";

const IDEAS: (KnowledgeBaseFormValues & { files: string[] })[] = [
  {
    name: "Product handbook",
    description: "Specs, policies and FAQs your team keeps asking about.",
    visibility: "private",
    files: ["specs.md", "faq.md", "pricing.md"],
  },
  {
    name: "Research notes",
    description: "Papers, notes and summaries you want to search by asking questions.",
    visibility: "private",
    files: ["paper-notes.md", "summary.txt"],
  },
  {
    name: "Course materials",
    description: "Lecture notes, readings and assignments for a class you're taking.",
    visibility: "private",
    files: ["week-01.md", "syllabus.txt"],
  },
];

export function StarterGrid() {
  return (
    <CardGrid>
      {IDEAS.map(({ files, ...idea }) => (
        <li key={idea.name}>
          <NewKnowledgeBase
            signedIn
            defaults={idea}
            trigger={(open) => (
              <KnowledgeBaseCard
                onClick={open}
                title={idea.name}
                badge={<Badge icon={<SparkleIcon className="size-3 text-brand" />}>Idea</Badge>}
                description={idea.description}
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
