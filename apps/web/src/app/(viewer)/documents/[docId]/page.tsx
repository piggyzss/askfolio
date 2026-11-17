/**
 * 单独一页看文档: 文档抽屉里 Preview 视图的「Open in new tab」打开这里 (PDF 除外, PDF 直接打开原文件).
 *
 * 只有文档的预览, 周围是深色 (布局在 app/(viewer)/layout.tsx): 没有站点顶栏, 没有标题栏, 没有切换.
 * 新标签页是用来读文档的; 想看被检索的文字 (Indexed), 回到抽屉里看.
 * 文件名在浏览器标签的标题里; 页面里另有一个只给读屏软件的 h1.
 *
 * 和抽屉用的是同一套查看器 (features/documents/components/viewers, 按格式选), 传 standalone 时只渲染预览:
 * md 渲染成 Markdown, docx 显示排版 (白纸直接放在深色背景上), txt 排成好读的样子.
 *
 * 权限由后端判断 (和抽屉一样: 主人, 或公开知识库的登录用户); 看不到就是 404.
 */

import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { DocumentDetail, DocumentDetailSkeleton } from "@/features/documents/components/document-detail";
import { getDocument } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { routes } from "@/lib/routes";

type Props = { params: Promise<{ docId: string }> };

// 标签页标题 (generateMetadata) 和页面本身都要这个文档: cache 让同一次渲染里只请求一次
const loadDocument = cache(getDocument);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { docId } = await params;
  const doc = await loadDocument(docId).catch(() => null);
  return { title: doc ? `${doc.filename} · Askfolio` : "Document · Askfolio" };
}

export default async function DocumentViewPage({ params }: Props) {
  const { docId } = await params;
  const doc = await loadPage(loadDocument(docId), routes.documentView(docId));

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="sr-only">{doc.filename}</h1>
      <Suspense fallback={<DocumentDetailSkeleton />}>
        <DocumentDetail doc={doc} standalone />
      </Suspense>
    </div>
  );
}
