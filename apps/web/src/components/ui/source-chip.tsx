"use client";

/**
 * 回答引用的来源文档: 一个小胶囊, 前面是品牌色的引用序号, 后面是文件名 (`1 embed-eval.md`).
 * 和回答正文里的角标 ¹ ² 对应. 不传 index 就只显示文件名 (没有对应的角标时).
 *
 * 传了 href 就是链接 (点开文档), 不传只是展示 (首页的预览卡片).
 * 文档被删了: 传 deleted, 变灰, 点不开, 悬停提示 "This document was deleted" (ui.sourceDeleted).
 * 客户端组件只是为了用 useT() 取这句文案; 服务端组件里照样能直接渲染.
 */

import Link from "next/link";
import { useT } from "@/components/layout/locale-provider";

const BASE = "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs";

export function SourceChip({
  index,
  name,
  href,
  deleted = false,
  className = "",
}: {
  index?: number;
  name: string;
  href?: string;
  deleted?: boolean;
  className?: string;
}) {
  const t = useT().ui;
  const content = (
    <>
      {index !== undefined && <span className={deleted ? "" : "text-brand"}>{index}</span>}
      <span className="truncate">{name}</span>
    </>
  );

  if (deleted) {
    return (
      <span title={t.sourceDeleted} className={`${BASE} border-line text-graphite/50 line-through ${className}`}>
        {content}
      </span>
    );
  }
  if (href) {
    return (
      // 文档在当前页的抽屉里打开 (地址加 ?doc=): scroll={false} 页面不要跳回顶部; replace 不往浏览器历史里加记录
      <Link
        href={href}
        replace
        scroll={false}
        className={`${BASE} border-line bg-canvas text-graphite transition hover:border-brand/40 hover:text-ink focus-ring ${className}`}
      >
        {content}
      </Link>
    );
  }
  return <span className={`${BASE} border-line bg-canvas text-graphite ${className}`}>{content}</span>;
}
