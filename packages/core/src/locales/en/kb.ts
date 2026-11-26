/** 知识库: 首页的列表, 新建 / 设置 / 删除, 知识库页的头部和标签 */

import { plural, pluralWord } from "../../format";

export const kb = {
  /** 首页 "Your libraries" 区块 (features/knowledge-base/components/browser.tsx) */
  browser: {
    title: "Your libraries",
    emptyHint: "You don't have any yet. Not sure where to start? Pick an idea and we'll fill in the details.",
    searchPlaceholder: "Search by name or description",
    searchLabel: "Search your libraries",
    /** 搜索没有结果, query 是输入的字 */
    noMatch: (query: string) => `No libraries match “${query}”.`,
  },
  /** 卡片底部 "3 documents": 数字单独放大, 这里只是数字后面的词 */
  documentsWord: (n: number) => pluralWord(n, "document"),
  /** 还没有知识库时的示例想法 (features/knowledge-base/components/starter-grid.tsx), 顺序和那里的示例文件名对应 */
  starter: {
    badge: "Idea",
    ideas: [
      { name: "Product handbook", description: "Specs, policies and FAQs your team keeps asking about." },
      { name: "Research notes", description: "Papers, notes and summaries you want to search by asking questions." },
      { name: "Course materials", description: "Lecture notes, readings and assignments for a class you're taking." },
    ],
  },
  /** 新建 / 设置共用的表单 */
  form: {
    name: "Name",
    namePlaceholder: "e.g. Product handbook",
    description: "Description",
    descriptionPlaceholder: "What's in here?",
    cancel: "Cancel",
  },
  /** 表单校验 (Server Action 返回, 显示在字段下面 / 表单底部) */
  validation: {
    nameRequired: "Give it a name.",
    nameTooLong: "Keep the name under 80 characters.",
    descriptionTooLong: "Keep the description under 500 characters.",
    checkFields: "Please check the fields and try again.",
  },
  create: {
    button: "New library",
    title: "New library",
    description: "Upload documents to it next. You can change these settings any time.",
    submit: "Create",
    pending: "Creating…",
    signInTitle: "Sign in to create",
    signInDescription: "Libraries belong to your account. We'll bring you right back.",
  },
  /** 主人的操作: 设置, 删除 */
  owner: {
    settings: "Settings",
    settingsTitle: "Library settings",
    save: "Save changes",
    saving: "Saving…",
    delete: "Delete",
    deleteLabel: "Delete library",
    deleteTitle: "Delete library",
    /** 删除确认: 前面是知识库名 (单独的小框), 这里是名字后面的半句 */
    deleteWithDocuments: (n: number) => ` and its ${plural(n, "document")} will be deleted.`,
    deleteEmpty: " will be deleted.",
  },
  // 分享链接: 主人在知识库标题旁「分享」, 读者 (打开链接加入的人) 只读
  share: {
    button: "Share",
    title: "Share this library",
    intro: "Anyone who signs in with this link can read the documents. They can’t ask questions, upload or change anything.",
    create: "Create share link",
    creating: "Creating…",
    copy: "Copy link",
    readers: (n: number) =>
      n === 0 ? "Nobody has joined yet." : n === 1 ? "1 person joined with this link." : `${n} people joined with this link.`,
    stop: "Stop sharing",
    stopTitle: "Stop sharing?",
    stopBody: "The link stops working and everyone who joined loses access.",
    sharedEyebrow: "Shared with you",
    sharedAlert: "Someone shared this library with you. You can read its documents, but not ask questions or make changes.",
    leave: "Leave",
    leaveTitle: "Leave this library?",
    leaveBody: "It disappears from your list. You can join again with the link while it’s still shared.",
    sharedWithYou: "Shared with you",
    invalidTitle: "This link doesn’t work",
    invalidBody: "It may be mistyped, or the owner stopped sharing.",
    home: "Go to my libraries",
  },
  /** 知识库页的标签 */
  tabs: {
    label: "Library sections",
    documents: "Documents",
    ask: "Ask",
    learn: "Learn",
    indexing: "(indexing)",
  },
  /** 知识库页的头部 */
  page: {
    back: "Back",
    publicEyebrow: "Public library",
    created: (date: string) => `created ${date}`,
    visitorAlert:
      "You're viewing someone else's public library. You can read its documents, but not ask questions or make changes.",
  },
  // 知识点图谱 (/kb/{id}/graph)
  graph: {
    open: "Concept map",
    title: "Concept map",
    description: "The key concepts in these documents and how they relate. Ask can use it for overview questions.",
    none: "No concept map yet. Folio reads each section, picks out the key concepts and links them up. It takes a minute or two.",
    noneReader: "The owner hasn't built a concept map for this library yet.",
    build: "Build concept map",
    rebuild: "Rebuild",
    building: (progress: string | null) => (progress ? `Building… ${progress} sections read` : "Building…"),
    failed: "Building the concept map failed.",
    empty: "No concepts were found. Try again after adding more documents.",
    stats: (concepts: number, relations: number) => `${concepts} concepts · ${relations} links`,
    topics: "Topics",
    pick: "Click a concept to see how it relates to the others.",
    appearsIn: "Appears in",
    relations: "Links",
    types: { is_a: "is a kind of", part_of: "is part of", depends_on: "depends on", confused_with: "is easily confused with", related_to: "is related to" },
    concepts: (n: number) => `${n} concepts`,
  },
};
