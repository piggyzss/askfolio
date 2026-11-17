"use client";

/**
 * 知识库页的标签栏: Documents / Ask / Learn (学习链路: 上传 → 提问 → 学习), 和设置页同一种标签.
 *
 * 当前标签变了 (点了标签, 或者打开了带 ?tab= 的链接) 就记进这个知识库的 cookie (见 lib/kb-tab.ts),
 * 下次不带 ?tab= 进来时, 服务端直接打开这个标签.
 * 点标签不回服务器: 交给 useKbNav 只改地址 (见 components/layout/kb-nav.tsx), 工作区按地址换显示哪一块.
 */

import { useEffect } from "react";
import { useKbNav } from "@/components/layout/kb-nav";
import { LinkTabs } from "@/components/ui/link-tabs";
import { KB_TABS, type KbTab, rememberKbTab } from "@/lib/kb-tab";
import { LEARN_ENABLED } from "@/lib/features";
import { routes } from "@/lib/routes";

const LABELS: Record<KbTab, string> = { documents: "Documents", ask: "Ask", learn: "Learn" };

export function KbTabs({
  kbId,
  current,
  indexing,
}: {
  kbId: string;
  current: KbTab;
  /** 有文档在后台处理: Documents 旁边一个跳动的小点 (在 Ask / Learn 里也看得到还没处理完) */
  indexing: boolean;
}) {
  const path = routes.knowledgeBase(kbId);
  const nav = useKbNav();

  useEffect(() => {
    rememberKbTab(path, current);
  }, [path, current]);

  return (
    <LinkTabs
      label="Knowledge base sections"
      current={current}
      navigate={nav ?? undefined}
      tabs={KB_TABS.map((id) => ({
        id,
        href: routes.knowledgeBaseTab(kbId, id),
        label:
          id === "documents" && indexing ? (
            <span className="flex items-center gap-1.5">
              {LABELS[id]}
              <span className="size-1.5 animate-pulse rounded-full bg-brand" />
              <span className="sr-only">(indexing)</span>
            </span>
          ) : id === "learn" && !LEARN_ENABLED ? (
            // 还没上线: 标签在, 旁边小字 soon (点进去是 "即将推出")
            <span className="flex items-center gap-1.5">
              {LABELS[id]}
              <span className="rounded-full bg-brand/10 px-1.5 font-mono text-[10px] leading-4 text-brand">soon</span>
            </span>
          ) : (
            LABELS[id]
          ),
      }))}
    />
  );
}
