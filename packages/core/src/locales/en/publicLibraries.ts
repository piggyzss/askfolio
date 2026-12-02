/**
 * 公共知识库 (平台按许可证收录的开源文档): 目录页、库的页面、切换列表里的分组 (网页和手机共用).
 * 规则见 docs/ideas/rag/web-docs-source.md「公共知识库」.
 */
export const publicLibraries = {
  title: "Public libraries",
  intro: "Official open-source docs, kept up to date. Free to add.",
  searchLabel: "Search public libraries",
  searchPlaceholder: "Search React, Django, Postgres…",
  /** 标签筛选的第一项 */
  allTags: "All",
  /** 固定的标签词表 (后端 CatalogTag) 的显示名 */
  tags: {
    frontend: "Frontend",
    backend: "Backend",
    python: "Python",
    javascript: "JavaScript",
    database: "Database",
    ai: "AI",
    devops: "DevOps",
    mobile: "Mobile",
    language: "Programming languages",
    writing: "Writing",
    product: "Product",
    english: "Learn English",
    knowledge: "General knowledge",
  } as Record<string, string>,
  add: "Add",
  added: "Added",
  adding: "Adding…",
  /** 已添加几个 / 最多几个 */
  addedOf: (added: number, limit: number) => `${added} of ${limit} added`,
  pages: (n: number) => `${n} ${n === 1 ? "page" : "pages"}`,
  /** 首页卡片底部: 大号数字后面那个词 */
  pagesWord: (n: number) => (n === 1 ? "page" : "pages"),
  empty: "No public library matches that yet.",
  request: "Missing a framework?",
  requestLink: "Request it",
  /** 申请收录: 先走邮件 (反馈渠道), 主题行 */
  requestSubject: "Public library request",
  /** 一个公共库的页面 */
  badge: (license: string) => `PUBLIC · ${license}`,
  maintained: "Maintained by Askfolio",
  source: "Source",
  version: "Version",
  license: "License",
  updated: "Updated",
  readOnly: "Read-only. Your questions, rounds and review cards are yours alone.",
  /** 相同方式共享 (CC BY-SA) 的库: 提问、练习的地方多这一行 */
  shareAlike: (name: string, license: string) =>
    `Answers, questions and explanations here are adapted from ${name} and shared under ${license}.`,
  frozen: "A newer version of these docs is available.",
  openNewer: "Open the newer version",
  notAdded: "Add this library to ask questions and practice with it.",
  remove: "Remove from my libraries",
  removeTitle: "Remove this library?",
  removeBody: "It leaves your list. Your questions, rounds and review cards stay, and come back if you add it again.",
  eraseRecords: "Also delete my questions, rounds and review cards in it",
  // 手机上「···」里的第二项, 和它的确认说明 (网页是确认框里的勾选框 eraseRecords)
  removeAndErase: "Remove and delete my records",
  eraseBody: "It leaves your list, and your questions, rounds, review cards and reports in it are deleted for good.",
  removeConfirm: "Remove",
  /** 切换列表里的两组 + 浏览入口 */
  groupMine: "My libraries",
  groupPublic: "Public libraries",
  browse: "Browse public libraries",
  browseHint: "Official docs, kept up to date · React, Next.js, Python, LangGraph, Wikipedia…",
  browseAction: "Browse",
};
