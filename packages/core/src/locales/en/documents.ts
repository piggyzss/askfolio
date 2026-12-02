/** 文档: 列表, 状态, 上传, 删除 / 重试, 文档抽屉 (查看器的外壳) */

import { plural, pluralWord } from "../../format";

export const documents = {
  /** 格式的人话名称 (列表小字, 文档抽屉元信息), 键是 @askfolio/core/formats 的 ext. Markdown / PDF / Word 是专有名词 */
  fileTypes: { MD: "Markdown", TXT: "Plain text", PDF: "PDF", DOCX: "Word", FILE: "File" },
  /** 悬停在 "排队中 / 处理中" 的胶囊上 */
  statusHint: "Indexing runs in the background. Each file goes from Queued to Ready, usually in a few seconds.",
  /** 标题旁边跳动的小点后面的字 */
  indexing: "Indexing",
  /** 主人列表的表头 */
  columns: { name: "Name", status: "Status", type: "Type", size: "Size", added: "Added" },
  view: "View",
  viewLabel: (filename: string) => `View ${filename}`,
  chars: (n: number) => plural(n, "char"),
  /** 抽屉头部那一行: "· added Nov 6, 14:53" */
  added: (date: string) => `added ${date}`,
  /** 页面头部的统计: 数字放大显示, 所以只给数字后面的词; readyOf 里 {ready} {total} 换成数字 */
  stats: {
    readyOf: "{ready} of {total} ready",
    documentsWord: (n: number) => pluralWord(n, "document"),
    chunksWord: (n: number) => pluralWord(n, "chunk"),
  },
  /** 列表上方: 有文档 Ready 了, 还没去过 Ask (ask-nudge.tsx) */
  askNudge: {
    title: (filename: string) => `${filename} is ready.`,
    text: "Ask a question and every answer links back to the original text.",
    action: "Ask a question",
    /** 手机上按钮的短字 */
    actionShort: "Ask",
    dismiss: "Dismiss",
  },
  search: {
    placeholder: "Filter by name",
    label: "Filter documents by name",
    noMatch: (query: string) => `No documents match “${query}”.`,
  },
  delete: {
    label: (filename: string) => `Delete ${filename}`,
    title: "Delete document",
    /** 前面是文件名 (单独的小框), 这里是后半句 */
    body: " will be removed from this library.",
  },
  retryLabel: (filename: string) => `Retry ${filename}`,
  /** 访客看到的只读列表 */
  readOnly: {
    title: "Documents",
    summary: (ready: number, total: number) => `${ready} of ${plural(total, "document")} ready.`,
    emptyTitle: "No documents yet",
    emptyBody: "The owner hasn't uploaded anything to this library.",
  },
  upload: {
    button: "Upload file",
    uploading: "Uploading…",
    /** 给人看的格式名 (accept 在 upload-rules.ts) */
    formats: "Markdown, text, PDF or Word (.docx)",
    /** "Markdown, text, PDF or Word (.docx), up to 4 MB" */
    hint: (formats: string, size: string) => `${formats}, up to ${size}`,
    inputLabel: (hint: string) => `Upload a file: ${hint}`,
    /** 每人能存多少 (数字在 @askfolio/core/formats): 上传按钮的说明, 手机的上传方块 */
    storageLimit: (docs: number, pages: number) => `Up to ${docs} documents (about ${pages.toLocaleString("en-US")} pages) in total.`,
    /** limit = storageLimit 那句 */
    tooltip: (hint: string, limit: string) => `Upload a file. ${hint}. ${limit}`,
    tooltipPanelDrop: " You can also drop files anywhere on this panel.",
    dropHere: "Drop a file here to add it",
    chooseFromComputer: "or choose one from your computer",
    /** 拖放区格式小标签后面: 单个文件多大, 一共能存多少 */
    upTo: (size: string, docs: number, pages: number) =>
      `up to ${size} each, ${docs} documents (about ${pages.toLocaleString("en-US")} pages) in total`,
    release: "Release to upload",
    dropFiles: "Drop files here",
    /** Server Action 返回的提示 (弹出提示) */
    chooseFile: "Choose a file to upload.",
    duplicate: (filename: string) => `${filename} was already uploaded. No duplicate was created.`,
    tooLarge: (filename: string, size: string) => `${filename} is larger than ${size}.`,
    unsupported: (filename: string, formats: string, accept: string) =>
      `${filename} isn't supported. Upload ${formats} (${accept}).`,
  },
  /** 从网页导入 (网页: 工具栏的 "Add web page" + 弹窗; 手机: 知识库标签里拍照上传下面一行 + 底部抽屉) */
  webImport: {
    button: "Add web page",
    title: "Add a web page",
    description: "An article, a docs page, a GitHub Markdown file or llms.txt.",
    inputLabel: "Web page link",
    placeholder: "https://",
    submit: "Import",
    importing: "Importing…",
    note: "Saved only in your library, with a link back to the page. Sites that don't allow it and pages behind a login can't be imported.",
    /** 什么都没填就点了导入 */
    emptyUrl: "Paste a link to a web page first.",
    /** 同一个网页 (内容也一样) 已经导入过 */
    duplicate: (filename: string) => `${filename} was already imported. No duplicate was created.`,
    /** 手机: 知识库标签里的那一行 */
    entry: "From a web page",
    entrySub: "Paste a link to an article or docs page",
    /** 文档详情里的出处一行: "From docs.example.org · Retrieved Nov 27, 2026 · MIT"; 网站名是链接, 单独放 */
    from: "From",
    openSource: (host: string) => `Open the original page on ${host}`,
    retrieved: (date: string) => `Retrieved ${date}`,
  },
  /** 没读成功的常见原因 (core documents.ts 的 failureReason), 不带文件名: 列表那一行已经写着是哪一份 */
  failure: {
    noText: "No text we can read. It may be a scanned copy.",
    missing: "The original file is missing. Upload it again.",
  },
  /** 文档抽屉 */
  detail: {
    indexingFailed: (error: string) => `Indexing failed: ${error}`,
    truncated: (shown: number, total: number) =>
      `Showing the first ${shown.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} characters.`,
    loading: "Loading",
  },
  /** 查看器的外壳: 两个视图, 顶栏 */
  viewer: {
    label: "View",
    preview: "Preview",
    indexed: "Indexed",
    indexedHint: "The text Askfolio searches and cites. Citations are highlighted here.",
    /** 从引用点过来时, 框住被引用段落的卡片上方那一行 */
    cited: "The answer quotes this part",
    openInNewTab: "Open in new tab",
    docxLoading: "Loading the document…",
    docxFailed: "This document couldn’t be displayed. Switch to Indexed to see its text.",
    pdfCitedPage: (page: number) => `The highlighted passage is on page ${page}.`,
    pdfViewPage: "View it in the PDF",
  },
};
