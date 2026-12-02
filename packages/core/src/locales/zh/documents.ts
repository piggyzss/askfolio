import type { Dictionary } from "..";

export const documents: Dictionary["documents"] = {
  fileTypes: { MD: "Markdown", TXT: "纯文本", PDF: "PDF", DOCX: "Word", FILE: "文件" },
  statusHint: "索引在后台建立。每个文件从「排队中」到「已就绪」，一般只要几秒。",
  indexing: "正在建索引",
  columns: { name: "名称", status: "状态", type: "类型", size: "大小", added: "添加时间" },
  view: "查看",
  viewLabel: (filename: string) => `查看 ${filename}`,
  chars: (n: number) => `${n.toLocaleString("en-US")} 字`,
  added: (date: string) => `添加于 ${date}`,
  stats: {
    readyOf: "{total} 个文档，{ready} 个已就绪",
    documentsWord: () => "个文档",
    chunksWord: () => "个片段",
  },
  /** 列表上方: 有文档 Ready 了, 还没去过 Ask (ask-nudge.tsx) */
  askNudge: {
    title: (filename: string) => `${filename} 已就绪。`,
    text: "现在可以提问了，每个回答都会标出原文出处。",
    action: "去提问",
    /** 手机上按钮的短字 */
    actionShort: "提问",
    dismiss: "关闭",
  },
  search: {
    placeholder: "按名称筛选",
    label: "按名称筛选文档",
    noMatch: (query: string) => `没有名称包含「${query}」的文档。`,
  },
  delete: {
    label: (filename: string) => `删除 ${filename}`,
    title: "删除文档",
    body: " 会从这个知识库里移除。",
  },
  retryLabel: (filename: string) => `重试 ${filename}`,
  readOnly: {
    title: "文档",
    summary: (ready: number, total: number) => `${total} 个文档，${ready} 个已就绪。`,
    emptyTitle: "还没有文档",
    emptyBody: "主人还没有往这个知识库上传任何文件。",
  },
  upload: {
    button: "上传文件",
    uploading: "正在上传…",
    formats: "Markdown、纯文本、PDF 或 Word（.docx）",
    hint: (formats: string, size: string) => `支持 ${formats}，不超过 ${size}`,
    inputLabel: (hint: string) => `上传文件：${hint}`,
    storageLimit: (docs: number, pages: number) => `总共最多 ${docs} 份文档（约 ${pages.toLocaleString("en-US")} 页）。`,
    tooltip: (hint: string, limit: string) => `上传文件。${hint}。${limit}`,
    tooltipPanelDrop: "也可以把文件拖到这块面板的任意位置。",
    dropHere: "把文件拖到这里",
    chooseFromComputer: "或者从电脑里选一个",
    upTo: (size: string, docs: number, pages: number) =>
      `单个不超过 ${size}，总共最多 ${docs} 份（约 ${pages.toLocaleString("en-US")} 页）`,
    release: "松开即可上传",
    dropFiles: "把文件拖到这里",
    chooseFile: "请选择要上传的文件。",
    duplicate: (filename: string) => `${filename} 已经上传过了，没有重复添加。`,
    tooLarge: (filename: string, size: string) => `${filename} 超过了 ${size}。`,
    unsupported: (filename: string, formats: string, accept: string) =>
      `不支持 ${filename} 的格式。请上传 ${formats}（${accept}）。`,
  },
  webImport: {
    button: "添加网页",
    title: "添加一个网页",
    description: "一篇文章、一页文档、GitHub 上的 Markdown 文件或 llms.txt。",
    inputLabel: "网页链接",
    placeholder: "https://",
    submit: "导入",
    importing: "正在导入…",
    note: "只保存在你自己的知识库里，并附上原网页的链接。网站不允许的、要登录才能看的网页没法导入。",
    emptyUrl: "先粘贴一个网页链接。",
    duplicate: (filename: string) => `${filename} 已经导入过了，没有重复添加。`,
    entry: "从网页导入",
    entrySub: "粘贴一篇文章或文档页的链接",
    from: "来自",
    openSource: (host: string) => `在 ${host} 打开原网页`,
    retrieved: (date: string) => `抓取于 ${date}`,
  },
  failure: {
    noText: "里面没有能读的文字，可能是扫描版",
    missing: "原文件找不到了，重新上传一次吧",
  },
  detail: {
    indexingFailed: (error: string) => `建索引失败：${error}`,
    truncated: (shown: number, total: number) =>
      `共 ${total.toLocaleString("en-US")} 个字符，这里只显示前 ${shown.toLocaleString("en-US")} 个。`,
    loading: "正在加载",
  },
  viewer: {
    label: "视图",
    preview: "预览",
    indexed: "索引文本",
    indexedHint: "Askfolio 检索和引用的就是这份文字，引用的段落会在这里高亮。",
    /** 从引用点过来时, 框住被引用段落的卡片上方那一行 */
    cited: "回答引用了这一段",
    openInNewTab: "在新标签页打开",
    docxLoading: "正在加载文档…",
    docxFailed: "这份文档没法显示。切换到「索引文本」可以看它的文字。",
    pdfCitedPage: (page: number) => `高亮的段落在第 ${page} 页。`,
    pdfViewPage: "在 PDF 里查看",
  },
};
