"use client";

/**
 * 窄屏 (平板竖屏, 手机) 上的文档入口: 一个 "Documents" 按钮 (和 History 一样的灰色文字按钮), 点开从右侧滑出抽屉, 里面是文档列表和上传.
 * 宽屏上文档列表常驻在左栏, 不需要它.
 *
 * 为什么不用 "Ask / Documents" 两个标签: 手机上来这一页多半是为了提问, 文档管理是偶尔的事,
 * 不值得永远占着屏幕顶上的位置; 点回答里的引用也是直接打开文档抽屉, 不用切标签.
 *
 * 列表本身由服务端渲染好, 作为 children 传进来: 这里只管开 / 关.
 */

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { FileIcon } from "@/components/ui/icons";
import { plural } from "@/lib/format";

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
  const label = plural(total, "document");

  return (
    <>
      {/* 和旁边的 History 一模一样 (ghost, 图标 + 一个词): 标题栏右边的两个入口是一组, 不带数字 -
          文档数在页面头部的概况那一行, 抽屉打开后标题下面也有 */}
      <Button variant="ghost" size="compact" onClick={() => setOpen(true)}>
        <FileIcon />
        Documents
        {/* 有文档在处理: 一个跳动的小点 (页面头部的概况那一行也会写 "2 of 6 ready") */}
        {indexing && <span aria-label="Indexing" className="size-1.5 animate-pulse rounded-full bg-brand" />}
      </Button>
      <Drawer open={open} onClose={() => setOpen(false)} title="Documents" meta={label}>
        {/* 上方少 8px: 搜索框自己有 pt-4 (见 document-search.tsx), 合起来和以前一样 */}
        <div className="px-4 pt-2 pb-4">{children}</div>
      </Drawer>
    </>
  );
}
