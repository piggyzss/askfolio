/**
 * 知识库详情页的文档列表 (Server Component).
 *
 * 每行 = 文件类型 | 文件名 (点开查看) + 一行小字 | 状态 · View · 删除.
 * 查看不跳页: 链接只是给当前地址加上 ?doc=<id>, 知识库页据此打开抽屉. replace: 开关抽屉不往浏览器历史里加记录.
 * 重试按钮是普通 form + Server Action, 不需要 JS 也能工作, 所以整个列表留在服务端.
 *
 * compact: 知识库页左栏 / 移动端文档抽屉里的窄版 - 放在一个面板里, 行没有自己的边框 (悬停才有底色),
 *          状态并进小字那一行, 不要 View 按钮 (点整行就是查看). 正在抽屉里看的那一行高亮;
 *          上面有按文件名过滤的搜索框 (document-search.tsx); 失败的行在状态胶囊旁边有重试图标.
 */

import Link from "next/link";
import { buttonClasses, textLinkClasses } from "@/components/ui/button";
import { FileTileArt } from "@/components/illustrations/scenes";
import { EyeIcon } from "@/components/ui/icons";
import { StatusPill } from "@/components/ui/status-pill";
import type { Document } from "@/lib/api/client";
import { fileTypeLabel, formatBytes, formatDate, plural } from "@/lib/format";
import { retryDocumentAction } from "./actions";
import { DeleteDocumentButton } from "./delete-document-button";
import { RetryDocumentButton } from "./retry-document-button";
import { DocumentSearch } from "./document-search";
import { routes } from "@/lib/routes";

type ListProps = {
  kbId: string;
  documents: Document[];
  owner: boolean;
  compact?: boolean;
  /** 正在文档抽屉里看的那一个 (地址里的 ?doc=), 这一行高亮 */
  activeId?: string;
};

export function DocumentList({ documents, ...props }: ListProps) {
  // 窄版: 上面加一个按文件名过滤的搜索框 (空列表时页面根本不渲染列表, 换成拖放区)
  if (props.compact) {
    return (
      <DocumentSearch
        rows={documents.map((doc) => ({ id: doc.id, name: doc.filename, row: <DocumentRow doc={doc} {...props} /> }))}
      />
    );
  }
  return (
    <ul className={props.compact ? "space-y-0.5" : "space-y-1.5"}>
      {documents.map((doc) => (
        <DocumentRow key={doc.id} doc={doc} {...props} />
      ))}
    </ul>
  );
}

function DocumentRow({
  kbId,
  doc,
  owner,
  compact = false,
  activeId,
}: Omit<ListProps, "documents"> & { doc: Document }) {
  const viewHref = routes.document(kbId, doc.id);
  const isMarkdown = doc.content_type === "text/markdown";
  const active = doc.id === activeId;

  return (
    // 整行可点: 文件名链接的 ::after 铺满整行 (li 是 relative). 行里另外能点的 (Retry, View, 删除) 抬到它上面 (relative z-10)
    <li
      className={`group relative flex items-center transition-colors duration-200 ${
        compact
          ? `gap-3 rounded-xl p-2 ${active ? "bg-brand-wash" : "hover:bg-canvas"}`
          : "gap-3.5 rounded-2xl border border-line bg-surface py-2.5 pr-2.5 pl-2.5 shadow-card hover:border-brand/40 hover:bg-brand-wash md:pr-3.5"
      }`}
    >
      {/* 和知识库卡片同一种图块: 浅色圆角底 + 小插画 */}
      <span
        aria-hidden="true"
        className={`grid shrink-0 place-items-center rounded-xl ${
          compact ? "size-9" : "size-11"
        } ${isMarkdown ? "bg-art-lilac/15" : "bg-art-sky/20"}`}
      >
        <FileTileArt
          ext={isMarkdown ? "MD" : "TXT"}
          color={isMarkdown ? "lilac" : "sky"}
          className={`${compact ? "w-6" : "w-7"} transition-transform duration-300 group-hover:-rotate-6`}
        />
      </span>

      <div className="min-w-0 flex-1">
        <Link
          href={viewHref}
          replace
          scroll={false}
          aria-current={active ? "page" : undefined}
          className={`block truncate text-sm transition group-hover:text-brand after:absolute after:inset-0 after:rounded-xl focus-ring ${
            compact ? (active ? "text-ink" : "text-ink/80") : "font-medium text-ink"
          }`}
        >
          {doc.filename}
        </Link>
        {compact ? (
          // 状态胶囊 + 大小. 失败时: 胶囊紧挨着一个重试图标 (主人才有); 失败原因不占位置, 悬停胶囊看.
          // 用 div 不用 p: 重试按钮是一个 <form>, 放在 <p> 里是不合法的 HTML (水合时会报错)
          <div className="mt-1 flex items-center gap-2 text-xs text-graphite">
            {doc.status === "failed" ? (
              <span className="flex items-center gap-0.5">
                <span title={doc.error ?? undefined} className="relative z-10">
                  <StatusPill status={doc.status} />
                </span>
                {owner && <RetryDocumentButton kbId={kbId} docId={doc.id} filename={doc.filename} />}
              </span>
            ) : (
              <>
                <StatusPill status={doc.status} />
                {formatBytes(doc.size_bytes)}
              </>
            )}
          </div>
        ) : doc.status === "failed" ? (
          <form action={retryDocumentAction.bind(null, kbId, doc.id)} className="relative z-10 mt-0.5 text-xs">
            <span className="text-danger">{doc.error}</span>
            {owner && (
              <button
                type="submit"
                className={`ml-2 ${textLinkClasses}`}
              >
                Retry
              </button>
            )}
          </form>
        ) : (
          <p className="mt-0.5 truncate text-xs text-graphite">
            {fileTypeLabel(doc.content_type)} · {formatBytes(doc.size_bytes)}
            {doc.stats && <span className="hidden sm:inline"> · {plural(doc.stats.chars, "char")}</span>} ·{" "}
            {formatDate(doc.created_at)}
          </p>
        )}
      </div>

      {!compact && (
        <>
          <StatusPill status={doc.status} />
          {/* hidden 放在外层: buttonClasses 自带 inline-flex, 和 hidden 写在同一个元素上会互相打架 */}
          <span className="relative z-10 hidden sm:block">
            <Link href={viewHref} replace scroll={false} aria-label={`View ${doc.filename}`} className={buttonClasses("ghost", "sm")}>
              <EyeIcon />
              View
            </Link>
          </span>
        </>
      )}
      {owner && (
        <span className="relative z-10">
          <DeleteDocumentButton kbId={kbId} docId={doc.id} filename={doc.filename} />
        </span>
      )}
    </li>
  );
}
