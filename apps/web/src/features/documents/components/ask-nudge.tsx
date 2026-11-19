"use client";

/**
 * Documents 列表上方的一行提示: 有文档 Ready 了, 而这个知识库还没进过 Ask, 告诉用户下一步可以去提问.
 * 第一份文档处理完时用户还停在 Documents (知识库不空了, 拖放区没了), 没有这一行就不知道该干什么.
 * 进过 Ask 一次 (kb-tabs.tsx 记下) 或点了关闭, 就不再出现.
 *
 * 读 localStorage 只能在浏览器: 先不渲染, 挂载后再决定显示, 服务端和浏览器第一次渲染一致.
 */

import { useEffect, useState } from "react";
import { KbTabLink } from "@/components/layout/kb-nav";
import { useT } from "@/components/layout/locale-provider";
import { IconButton } from "@/components/ui/icon-button";
import { ArrowRightIcon, CloseIcon, SparkleIcon } from "@/components/ui/icons";
import { hasVisitedAsk, markAskVisited } from "@/lib/kb-tab";
import { routes } from "@/lib/routes";

export function AskNudge({ kbId, readyName }: { kbId: string; /** 第一份 Ready 的文档名; 没有就不提示 */ readyName?: string }) {
  const t = useT().documents.askNudge;
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(readyName !== undefined && !hasVisitedAsk(kbId));
  }, [kbId, readyName]);

  if (!show || readyName === undefined) return null;
  return (
    <div className="mt-4 flex items-center gap-3 rounded-2xl border border-brand/20 bg-brand/5 py-2.5 pr-2 pl-4 text-sm">
      <SparkleIcon className="size-4 shrink-0 text-brand" />
      <p className="min-w-0 flex-1 truncate text-graphite sm:whitespace-normal">
        <span className="text-ink">{t.title(readyName)}</span>
        {/* 手机上一行放不下: 只留 "xx 已就绪" 和按钮 */}
        <span className="hidden sm:inline"> {t.text}</span>
      </p>
      <KbTabLink
        href={routes.knowledgeBaseTab(kbId, "ask")}
        className="group inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 font-medium text-brand transition hover:bg-brand/10 focus-ring"
      >
        <span className="hidden sm:inline">{t.action}</span>
        <span className="sm:hidden">{t.actionShort}</span>
        <ArrowRightIcon className="size-3.5 transition group-hover:translate-x-0.5" />
      </KbTabLink>
      <IconButton
        label={t.dismiss}
        size="sm"
        onClick={() => {
          markAskVisited(kbId);
          setShow(false);
        }}
      >
        <CloseIcon className="size-3.5" />
      </IconButton>
    </div>
  );
}
