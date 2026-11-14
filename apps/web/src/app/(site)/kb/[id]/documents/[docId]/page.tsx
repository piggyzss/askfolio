/**
 * 旧的文档查看页地址: /kb/{知识库 id}/documents/{文档 id}
 *
 * 现在查看文档是在知识库页上打开抽屉 (?doc=<id>), 不再是单独的页面.
 * 这个地址保留下来只做跳转, 以前分享出去的链接还能用.
 */

import { redirect } from "next/navigation";
import { routes } from "@/lib/routes";

export default async function DocumentPage({ params }: { params: Promise<{ id: string; docId: string }> }) {
  const { id, docId } = await params;
  redirect(routes.document(id, docId));
}
