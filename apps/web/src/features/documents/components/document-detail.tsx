/**
 * 文档详情 (Server Component): 抽屉里显示的内容. 内容在服务端取好再渲染, 不需要客户端再请求一次.
 *
 * 权限和文档列表一样 (后端判断): 主人, 或公开知识库的登录用户. 只显示文本, 不提供原始文件下载.
 * 内容是后端存下的规范文本 (不管原文件是 md, txt, pdf 还是 docx), 正是会被切分, 检索的内容.
 * 这里只负责取内容, 怎么显示交给查看器: viewerFor(格式) 从登记表里选一个 (viewers/index.ts, 策略模式),
 * 每种格式一个查看器 (Markdown 有 Preview / Source, PDF 多一个原文件视图), 这里不分格式写 if.
 * 切分结果 (父块 / 子块) 是内部实现, 不给用户看.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { textLinkClasses } from "@/components/ui/button";
import { StatusPill } from "./status-pill";
import { type Document, getDocumentContent } from "@/lib/api/client";
import { ErrorCode, errorMessage, isApiError } from "@askfolio/core/api";
import { formatBytes, formatCalendarDate, formatDate, urlHost } from "@askfolio/core/format";
import { fileTypeLabel } from "@/lib/file-types";
import { getLocale, getT } from "@/lib/i18n-server";
import { failureText } from "../utils/failure";
import { type Range, viewerFor } from "./viewers";
import type { Dictionary } from "@askfolio/core/locales";

/** 抽屉标题下面的一行: 状态 + 类型, 大小, 字符数, 时间; 从网页导入的另起一行写出处; 失败时加上失败原因 (切分的块数是内部细节, 不显示) */
export async function DocumentMeta({ doc }: { doc: Document }) {
  const [dict, locale] = await Promise.all([getT(), getLocale()]);
  const t = dict.documents;
  const failure = doc.status === "failed" ? failureText(doc, dict) : null;
  return (
    <>
      <StatusPill status={doc.status} />
      <span className="font-mono">
        {fileTypeLabel(doc.content_type, t)} · {formatBytes(doc.size_bytes)}
        {doc.stats && ` · ${t.chars(doc.stats.chars)}`} · {t.added(formatDate(doc.created_at, locale))}
      </span>
      {doc.source && (
        <WebSourceLine
          source={doc.source}
          t={t.webImport}
          retrieved={formatCalendarDate(doc.source.fetched_at, locale)}
        />
      )}
      {failure && <p className="w-full text-sm text-danger">{t.detail.indexingFailed(failure)}</p>}
    </>
  );
}

/**
 * 出处: "From docs.example.org · Retrieved Nov 27, 2026 · MIT" (许可证有才写).
 * 网站名是链接, 在新标签页打开原网页 (noopener noreferrer: 新页面拿不到这个页面的 window, 也不带来源地址)
 */
function WebSourceLine({
  source,
  t,
  retrieved,
}: {
  source: NonNullable<Document["source"]>;
  t: Dictionary["documents"]["webImport"];
  retrieved: string;
}) {
  const host = urlHost(source.url);
  return (
    <span className="w-full">
      {t.from}{" "}
      <a
        href={source.url}
        target="_blank"
        rel="noopener noreferrer"
        title={t.openSource(host)}
        className={textLinkClasses}
      >
        {host}
      </a>
      {" · "}
      {t.retrieved(retrieved)}
      {source.license && ` · ${source.license}`}
    </span>
  );
}

/** standalone: 在单独的文档查看页里 (app/documents/[docId]), 不是知识库页的抽屉里 */
export async function DocumentDetail({
  doc,
  highlight,
  standalone,
}: {
  doc: Document;
  highlight?: Range;
  standalone?: boolean;
}) {
  // 内容单独取: 读不出文本的文件 (编码不对, 损坏, 扫描版 PDF) 取不到内容, 但抽屉的其余部分照常显示
  let content: Awaited<ReturnType<typeof getDocumentContent>> | null = null;
  let contentError: string | null = null;
  try {
    content = await getDocumentContent(doc.id);
  } catch (e) {
    if (!isApiError(e, ErrorCode.DOCUMENT_UNREADABLE)) throw e;
    contentError = errorMessage(e, await getT());
  }

  const t = (await getT()).documents.detail;
  if (!content) return <p className="px-5 py-10 text-center text-sm text-graphite">{contentError}</p>;

  const Viewer = viewerFor(doc.content_type, content.text_format);
  return (
    <Viewer
      docId={doc.id}
      text={content.text}
      pages={content.pages}
      highlight={highlight}
      standalone={standalone}
      footer={
        content.truncated && (
          <p className="border-t border-line px-5 py-3 text-sm text-graphite md:px-6">
            {t.truncated(content.text.length, content.total_chars)}
          </p>
        )
      }
    />
  );
}

/** label: 读屏软件读的 "Loading" (Suspense 的 fallback 不能是异步组件, 文案由页面传进来) */
export function DocumentDetailSkeleton({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3 px-5 py-6 md:px-6">
      <Skeleton className="h-7 w-40" />
      {["w-full", "w-11/12", "w-4/5", "w-full", "w-2/3"].map((w, i) => (
        <Skeleton key={i} className={`h-3.5 ${w}`} />
      ))}
    </div>
  );
}
