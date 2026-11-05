/**
 * 文档查看页：/kb/{知识库 id}/documents/{文档 id}
 *
 * 为什么是一个页面而不是弹窗：每个文档有自己的地址，可以分享、可以在新标签页打开；
 * 内容在服务端取好再渲染，不需要客户端再请求一次。
 *
 * 权限和文档列表一样（后端判断）：主人，或公开知识库的登录用户。只显示文本，不提供原始文件下载。
 * 显示的是原始文本（Markdown 不渲染）—— 这正是会被切分、检索的内容，所见即所索引。
 */

import { notFound } from "next/navigation";
import { BackLink } from "@/components/ui/back-link";
import { panelClasses } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatusPill } from "@/components/ui/status-pill";
import { getDocument, getDocumentContent, getKnowledgeBase } from "@/lib/api/client";
import { ErrorCode, errorMessage, isApiError } from "@/lib/api/errors";
import { fileTypeLabel, formatBytes, formatDate, plural } from "@/lib/format";
import { loadPage } from "@/lib/api/load-page";
import { CopyButton } from "@/components/ui/copy-button";
import { routes } from "@/lib/routes";

type Props = { params: Promise<{ id: string; docId: string }> };

export default async function DocumentPage({ params }: Props) {
  const { id, docId } = await params;

  const [kb, doc] = await loadPage(
    Promise.all([getKnowledgeBase(id), getDocument(docId)]),
    routes.document(id, docId),
  );
  // 地址里的知识库和文档对不上（手改了 URL）：当作不存在
  if (doc.kb_id !== kb.id) notFound();

  // 内容单独取：不是 UTF-8 的文件取不出文本，但页面的其余部分照常显示
  let content: Awaited<ReturnType<typeof getDocumentContent>> | null = null;
  let contentError: string | null = null;
  try {
    content = await getDocumentContent(docId);
  } catch (e) {
    if (!isApiError(e, ErrorCode.DOCUMENT_UNREADABLE)) throw e;
    contentError = errorMessage(e);
  }

  return (
    <>
      <BackLink href={routes.knowledgeBase(id)}>{kb.name}</BackLink>

      <section className="mt-8 animate-rise">
        <PageHeader
          eyebrow="Document"
          title={doc.filename}
          meta={
            <>
              <StatusPill status={doc.status} />
              <span>
                {fileTypeLabel(doc.content_type)} · {formatBytes(doc.size_bytes)}
                {doc.char_count != null && ` · ${plural(doc.char_count, "char")}`} · added {formatDate(doc.created_at)}
              </span>
            </>
          }
        >
          {doc.status === "failed" && doc.error && <p className="mt-3 text-sm text-danger">Indexing failed: {doc.error}</p>}
        </PageHeader>
      </section>

      <section className={`mt-8 overflow-hidden ${panelClasses}`}>
        <div className="flex items-center justify-between gap-3 border-b border-line bg-canvas/60 py-1.5 pr-1.5 pl-5">
          <span className="font-mono text-xs text-graphite">
            {content ? `${content.total_chars.toLocaleString("en-US")} characters` : "Content"}
          </span>
          {content && <CopyButton text={content.text} />}
        </div>
        {content ? (
          <>
            {/* 原始文本：等宽、保留换行和空格，长行自动折行（不出现横向滚动条） */}
            <pre className="overflow-x-auto px-5 py-5 font-mono text-sm leading-6 break-words whitespace-pre-wrap text-ink md:px-6">
              {content.text}
            </pre>
            {content.truncated && (
              <p className="border-t border-line px-5 py-3 text-sm text-graphite md:px-6">
                Showing the first {content.text.length.toLocaleString("en-US")} of{" "}
                {content.total_chars.toLocaleString("en-US")} characters.
              </p>
            )}
          </>
        ) : (
          <p className="px-5 py-10 text-center text-sm text-graphite">{contentError}</p>
        )}
      </section>
    </>
  );
}
