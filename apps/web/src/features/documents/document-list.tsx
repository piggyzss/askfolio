/**
 * 知识库详情页的文档列表（Server Component）。
 *
 * 不用表格：分隔线撑满整行，每行 = 文件类型图标块 | 文件名（点开查看）+ 一行小字 | 状态 · View · 删除。
 * 重试按钮是普通 form + Server Action，不需要 JS 也能工作，所以整个列表留在服务端。
 */

import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { EyeIcon, FileIcon } from "@/components/ui/icons";
import { StatusPill } from "@/components/ui/status-pill";
import type { Document } from "@/lib/api/client";
import { fileTypeLabel, formatBytes, formatDate, plural } from "@/lib/format";
import { retryDocumentAction } from "./actions";
import { DeleteDocumentButton } from "./delete-document-button";
import { routes } from "@/lib/routes";

export function DocumentList({ kbId, documents, owner }: { kbId: string; documents: Document[]; owner: boolean }) {
  return (
    <ul className={`divide-y divide-line overflow-hidden ${panelClasses}`}>
      {documents.map((doc) => (
        <DocumentRow key={doc.id} kbId={kbId} doc={doc} owner={owner} />
      ))}
    </ul>
  );
}

function DocumentRow({ kbId, doc, owner }: { kbId: string; doc: Document; owner: boolean }) {
  const viewHref = routes.document(kbId, doc.id);
  const isMarkdown = doc.content_type === "text/markdown";

  return (
    // group：删除按钮在桌面上悬停整行时才出现
    <li className="group flex items-center gap-4 px-5 py-3.5 transition hover:bg-canvas/60">
      {/* 文件类型图标块：Markdown 用浅品牌色，纯文本用中性色 —— 一眼区分类型，又不抢状态的颜色 */}
      <span
        className={`grid size-10 shrink-0 place-items-center rounded-md border ${
          isMarkdown ? "border-brand/15 bg-brand/8 text-brand" : "border-line bg-canvas text-graphite"
        }`}
      >
        <FileIcon className="size-4" />
      </span>

      <div className="min-w-0 flex-1">
        <Link href={viewHref} className="block truncate text-sm font-medium text-ink transition hover:text-brand">
          {doc.filename}
        </Link>
        {doc.status === "failed" ? (
          <form action={retryDocumentAction.bind(null, kbId, doc.id)} className="mt-0.5 text-xs">
            <span className="text-danger">{doc.error}</span>
            {owner && (
              <button
                type="submit"
                className="ml-2 font-medium text-ink underline decoration-line-strong underline-offset-4 transition hover:decoration-ink"
              >
                Retry
              </button>
            )}
          </form>
        ) : (
          <p className="mt-0.5 truncate text-xs text-graphite">
            {fileTypeLabel(doc.content_type)} · {formatBytes(doc.size_bytes)}
            {doc.char_count != null && <span className="hidden sm:inline"> · {plural(doc.char_count, "char")}</span>} ·{" "}
            {formatDate(doc.created_at)}
          </p>
        )}
      </div>

      <StatusPill status={doc.status} />
      {/* 手机上不显示：文件名本身就是查看链接，省出宽度给文件名。
          hidden 放在外层：buttonClasses 自带 inline-flex，和 hidden 写在同一个元素上会互相打架 */}
      <span className="hidden sm:block">
        <Link href={viewHref} aria-label={`View ${doc.filename}`} className={buttonClasses("ghost", "sm")}>
          <EyeIcon />
          View
        </Link>
      </span>
      {owner && <DeleteDocumentButton kbId={kbId} docId={doc.id} filename={doc.filename} />}
    </li>
  );
}
