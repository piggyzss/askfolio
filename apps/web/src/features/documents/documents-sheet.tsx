"use client";

/**
 * 窄屏 (平板竖屏, 手机) 上的文档入口: 一个 "4 documents" 按钮, 点开从右侧滑出抽屉, 里面是文档列表和上传.
 * 宽屏上文档列表常驻在左栏, 不需要它.
 *
 * 为什么不用 "Ask / Documents" 两个标签: 手机上来这一页多半是为了提问, 文档管理是偶尔的事,
 * 不值得永远占着屏幕顶上的位置; 点回答里的引用也是直接打开文档抽屉, 不用切标签.
 *
 * 列表本身由服务端渲染好, 作为 children 传进来: 这里只管开 / 关.
 */

import { useState } from "react";
import { Drawer } from "@/components/ui/drawer";
import { FileIcon } from "@/components/ui/icons";

export function DocumentsSheet({
  total,
  indexing,
  children,
}: {
  total: number;
  indexing: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const label = `${total} ${total === 1 ? "document" : "documents"}`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm whitespace-nowrap text-ink shadow-card transition hover:border-line-strong focus-ring"
      >
        <FileIcon className="size-4 text-graphite" />
        {label}
        {/* 有文档在处理: 和左栏 Documents 标题旁的 Indexing 同一个意思 */}
        {indexing && <span aria-label="Indexing" className="size-1.5 animate-pulse rounded-full bg-brand" />}
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} title="Documents" meta={label}>
        <div className="p-4">{children}</div>
      </Drawer>
    </>
  );
}
