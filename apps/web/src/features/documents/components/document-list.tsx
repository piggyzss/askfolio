/**
 * 知识库详情页的文档列表 (Server Component).
 *
 * 每行 = 文件类型 | 文件名 (点开查看) + 一行小字 | 状态 · View.
 * 查看不跳页: 链接只是给当前地址加上 ?doc=<id>, 知识库页据此打开抽屉.
 * replace: 开关抽屉不往浏览器历史里加记录 (和回答里的引用, 来源胶囊一致, 见 routes.document).
 * 重试按钮是普通 form + Server Action, 不需要 JS 也能工作, 所以整个列表留在服务端.
 *
 * compact: 知识库页 Documents 标签里主人的列表 - 一个文档一行 (名字, 状态, 类型, 大小, 添加日期, 删除),
 *          上面一行表头, 列宽固定 (COL) 才对得齐; 行之间一条细分隔线 (和 Learn 的章节目录一样), 悬停有底色, 不要 View 按钮 (点整行就是查看).
 *          正在抽屉里看的那一行高亮; 上面有按文件名过滤的搜索框 (document-search.tsx); 失败的行在状态胶囊旁边有重试图标.
 *          readOnly (添加了的公共知识库, 文档是平台的): 同样的窄版, 但没有重试和删除.
 * 宽版只给访客看 (只读): 每行一张小卡片, 有 View 按钮, 失败时显示原因, 没有重试和删除.
 */

import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { FileTileArt } from "@/components/illustrations/scenes";
import { EyeIcon } from "@/components/ui/icons";
import { StatusPill } from "./status-pill";
import { Tooltip } from "@/components/ui/tooltip";
import type { Document } from "@/lib/api/client";
import { fileType } from "@/lib/file-types";
import { formatBytes, formatDate } from "@askfolio/core/format";
import { fileTypeLabel } from "@/lib/file-types";
import { getLocale, getT } from "@/lib/i18n-server";
import { failureText } from "../utils/failure";
import type { Locale } from "@askfolio/core/i18n";
import type { Dictionary } from "@askfolio/core/locales";
import { DeleteDocumentButton } from "./delete-document-button";
import { RetryDocumentButton } from "./retry-document-button";
import { DocumentSearch } from "./document-search";
import { routes } from "@/lib/routes";

type ListProps = {
  kbId: string;
  documents: Document[];
  /** 窄版: 知识库页工作区里的列表, 带删除和重试 (readOnly 时不带) */
  compact?: boolean;
  /** 窄版但不是主人的 (公共知识库): 去掉重试和删除 */
  readOnly?: boolean;
  /** 正在文档抽屉里看的那一个 (地址里的 ?doc=), 这一行高亮 */
  activeId?: string;
  /** 窄版搜索框右边的操作 (圆形上传按钮) */
  searchAction?: React.ReactNode;
};

// 主人的列表 (compact) 一行一个文档, 各列固定宽度, 表头和每一行共用这几个类, 列才对得齐.
// 窄屏只留 图块 + 名字 + 状态 + 删除; 宽一点依次加上大小, 类型, 添加日期 (块数是内部细节, 不给用户看)
const COL = {
  // 窄屏状态列不占固定宽度 (表头也不写), 名字才放得下
  status: "shrink-0 sm:w-32",
  type: "hidden w-20 shrink-0 md:block",
  size: "hidden w-16 shrink-0 text-right sm:block",
  added: "hidden w-28 shrink-0 lg:block",
  actions: "w-8 shrink-0",
};

/** 主人列表的表头: 小号灰字, 和每一行同样的列宽 */
function ColumnHeader({ t }: { t: Dictionary["documents"]["columns"] }) {
  return (
    <div aria-hidden="true" className="flex items-center gap-4 border-b border-line px-3 pt-1 pb-2 text-xs text-graphite">
      <span className="min-w-0 flex-1">{t.name}</span>
      <span className={`hidden sm:block ${COL.status}`}>{t.status}</span>
      <span className={COL.type}>{t.type}</span>
      <span className={COL.size}>{t.size}</span>
      <span className={COL.added}>{t.added}</span>
      <span className={COL.actions} />
    </div>
  );
}

export async function DocumentList({ documents: raw, searchAction, ...props }: ListProps) {
  // 文案和语言在这里取一次, 交给每一行 (行是同步组件, 不各自再取)
  const [dict, locale] = await Promise.all([getT(), getLocale()]);
  const t = dict.documents;
  // 失败原因换成给用户看的那句 (字数超了之类有错误码的, 显示本地化的说明; utils/failure.ts)
  const documents = raw.map((doc) => (doc.status === "failed" ? { ...doc, error: failureText(doc, dict) } : doc));
  const i18n = { t, locale };
  // 主人的列表: 上面加一个按文件名过滤的搜索框和表头 (空列表时页面根本不渲染列表, 换成拖放区)
  if (props.compact) {
    return (
      <DocumentSearch
        action={searchAction}
        header={<ColumnHeader t={t.columns} />}
        rows={documents.map((doc) => ({
          id: doc.id,
          name: doc.filename,
          row: <DocumentRow doc={doc} {...props} {...i18n} />,
        }))}
      />
    );
  }
  return (
    <ul className="space-y-1.5">
      {documents.map((doc) => (
        <DocumentRow key={doc.id} doc={doc} {...props} {...i18n} />
      ))}
    </ul>
  );
}

function DocumentRow({
  kbId,
  doc,
  compact = false,
  readOnly = false,
  activeId,
  t,
  locale,
}: Omit<ListProps, "documents"> & { doc: Document; t: Dictionary["documents"]; locale: Locale }) {
  const viewHref = routes.document(kbId, doc.id);
  const type = fileType(doc.content_type);
  const active = doc.id === activeId;

  if (compact) {
    return (
      // 一行: 图块 | 名字 | 状态 | 类型 | 大小 | 添加日期 | 删除. 整行可点 (文件名链接的 ::after 铺满整行),
      // 重试和删除抬到它上面 (relative z-10)
      <li
        className={`group relative flex items-center gap-4 px-3 py-2.5 transition-colors duration-200 ${
          active ? "bg-brand-wash" : "hover:bg-brand-wash"
        }`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-3">
          <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-lg ${type.tile}`}>
            <FileTileArt ext={type.ext} color={type.color} className="w-6 transition-transform duration-300 group-hover:-rotate-6" />
          </span>
          <Link
            href={viewHref}
            replace
            scroll={false}
            aria-current={active ? "page" : undefined}
            className="truncate text-sm font-medium text-ink transition group-hover:text-brand after:absolute after:inset-0 after:rounded-xl focus-ring"
          >
            {doc.filename}
          </Link>
        </span>
        {/* 失败: 胶囊紧挨着一个重试图标; 失败原因不占位置, 悬停胶囊看.
            用 div 不用 p: 重试按钮是一个 <form>, 放在 <p> 里是不合法的 HTML (水合时会报错) */}
        <div className={`flex items-center gap-0.5 ${COL.status}`}>
          {doc.status === "pending" || doc.status === "processing" ? (
            // 还在处理: 悬停 (或键盘聚焦) 胶囊时说明 "在后台处理, 一般几秒" (代替原来新手引导里的那一步)
            <Tooltip
              describe
              wide
              content={t.statusHint}
              className="relative z-10"
            >
              <span tabIndex={0} className="rounded-full focus-ring">
                <StatusPill status={doc.status} />
              </span>
            </Tooltip>
          ) : (
            <span title={doc.error ?? undefined} className="relative z-10">
              <StatusPill status={doc.status} />
            </span>
          )}
          {doc.status === "failed" && !readOnly && <RetryDocumentButton kbId={kbId} docId={doc.id} filename={doc.filename} />}
        </div>
        <span className={`text-xs text-graphite ${COL.type}`}>{fileTypeLabel(doc.content_type, t)}</span>
        <span className={`font-mono text-xs text-graphite ${COL.size}`}>{formatBytes(doc.size_bytes)}</span>
        <span className={`text-xs text-graphite ${COL.added}`}>{formatDate(doc.created_at, locale)}</span>
        <span className={`relative z-10 ${COL.actions}`}>
          {!readOnly && <DeleteDocumentButton kbId={kbId} docId={doc.id} filename={doc.filename} />}
        </span>
      </li>
    );
  }

  return (
    // 整行可点: 文件名链接的 ::after 铺满整行 (li 是 relative). 行里另外能点的 (Retry, View, 删除) 抬到它上面 (relative z-10)
    <li
      className="group relative flex items-center gap-3.5 rounded-2xl border border-line bg-surface py-2.5 pr-2.5 pl-2.5 shadow-card transition-colors duration-200 hover:border-brand/40 hover:bg-brand-wash md:pr-3.5"
    >
      {/* 和知识库卡片同一种图块: 浅色圆角底 + 小插画 */}
      <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-lg ${type.tile}`}>
        <FileTileArt ext={type.ext} color={type.color} className="w-7 transition-transform duration-300 group-hover:-rotate-6" />
      </span>

      <div className="min-w-0 flex-1">
        <Link
          href={viewHref}
          replace
          scroll={false}
          className="block truncate text-sm font-medium text-ink transition group-hover:text-brand after:absolute after:inset-0 after:rounded-xl focus-ring"
        >
          {doc.filename}
        </Link>
        {doc.status === "failed" ? (
          <p className="mt-0.5 text-xs text-danger">{doc.error}</p>
        ) : (
          <p className="mt-0.5 truncate text-xs text-graphite">
            {fileTypeLabel(doc.content_type, t)} · {formatBytes(doc.size_bytes)}
            {doc.stats && <span className="hidden sm:inline"> · {t.chars(doc.stats.chars)}</span>} ·{" "}
            {formatDate(doc.created_at, locale)}
          </p>
        )}
      </div>

      <StatusPill status={doc.status} />
      {/* hidden 放在外层: buttonClasses 自带 inline-flex, 和 hidden 写在同一个元素上会互相打架 */}
      <span className="relative z-10 hidden sm:block">
        <Link href={viewHref} replace scroll={false} aria-label={t.viewLabel(doc.filename)} className={buttonClasses("ghost", "sm")}>
          <EyeIcon />
          {t.view}
        </Link>
      </span>
    </li>
  );
}

