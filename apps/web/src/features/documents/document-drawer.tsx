"use client";

/**
 * 知识库页上查看文档的抽屉. 打开哪个文档记在地址里 (?doc=<id>), 所以:
 *   - 内容由服务端渲染 (document-detail.tsx), 这里只负责 "开 / 关"
 *   - 刷新, 分享链接都还停在打开的状态
 *
 * 关闭 = 把 ?doc 从地址里去掉. 但服务端重新渲染要等一个来回, 所以用 useOptimistic 先在本地关上,
 * 抽屉立刻开始滑出; 服务端的结果回来后, open 本来就是 false, 乐观值自然作废.
 */

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { Drawer } from "@/components/ui/drawer";

type OpenDocument = { title: string; meta: React.ReactNode; body: React.ReactNode };

export function DocumentDrawer({ doc, closeHref }: { doc: OpenDocument | null; closeHref: string }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [open, setOpen] = useOptimistic(doc !== null);

  // 关上之后服务端不再给内容 (doc 变成 null), 但抽屉还要播滑出: 先留着上一次的内容
  const [shown, setShown] = useState(doc);
  if (doc && doc !== shown) setShown(doc);

  const close = () =>
    startTransition(() => {
      setOpen(false);
      router.replace(closeHref, { scroll: false });
    });

  return (
    <Drawer open={open} onClose={close} title={shown?.title ?? ""} meta={shown?.meta}>
      {shown?.body}
    </Drawer>
  );
}
