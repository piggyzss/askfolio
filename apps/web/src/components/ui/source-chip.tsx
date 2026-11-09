/**
 * 回答引用的来源文档: 一个小胶囊, 前面是品牌色的引用序号, 后面是文件名 (`1 embed-eval.md`).
 * 和回答正文里的角标 ¹ ² 对应.
 *
 * 传了 href 就是链接 (点开文档), 不传只是展示 (首页的预览卡片).
 * 文档被删了: 传 deleted, 变灰, 点不开, 悬停提示 "This document was deleted".
 */

import Link from "next/link";

const BASE = "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs";

export function SourceChip({
  index,
  name,
  href,
  deleted = false,
  onClick,
  className = "",
}: {
  index: number;
  name: string;
  href?: string;
  deleted?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const content = (
    <>
      <span className={deleted ? "" : "text-brand"}>{index}</span>
      <span className="truncate">{name}</span>
    </>
  );

  if (deleted) {
    return (
      <span title="This document was deleted" className={`${BASE} border-line text-graphite/50 line-through ${className}`}>
        {content}
      </span>
    );
  }
  if (href) {
    return (
      // scroll={false}: 文档在当前页的抽屉里打开 (地址加 ?doc=), 页面不要跳回顶部
      <Link
        href={href}
        scroll={false}
        onClick={onClick}
        className={`${BASE} border-line bg-canvas text-graphite transition hover:border-brand/40 hover:text-ink focus-ring ${className}`}
      >
        {content}
      </Link>
    );
  }
  return <span className={`${BASE} border-line bg-canvas text-graphite ${className}`}>{content}</span>;
}
