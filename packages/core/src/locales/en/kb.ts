/** 知识库: 首页的列表, 新建 / 设置 / 删除, 知识库页的头部和标签 */
export const kb = {
  /** 首页 "Your knowledge bases" 区块 (features/knowledge-base/components/browser.tsx) */
  browser: {
    title: "Your knowledge bases",
    emptyHint: "You don't have any yet. Not sure where to start? Pick an idea and we'll fill in the details.",
    filterLabel: "Filter by visibility",
    filters: { all: "All", private: "Private", public: "Public" },
    searchPlaceholder: "Search by name or description",
    searchLabel: "Search your knowledge bases",
    /** 搜索没有结果, query 是输入的字 */
    noMatch: (query: string) => `No knowledge bases match “${query}”.`,
    /** 筛选 Private / Public 后一个都没有 */
    noneOfKind: {
      private: "You don't have any private knowledge bases.",
      public: "You don't have any public knowledge bases.",
    },
  },
  /** 卡片底部 "3 documents": 数字单独放大, 这里只是数字后面的词 */
  documentsWord: (n: number) => (n === 1 ? "document" : "documents"),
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
    visibility: "Visibility",
    private: { label: "Private", description: "Only you can see this knowledge base and its documents." },
    public: { label: "Public", description: "Anyone signed in can find it and read its documents. Only you can edit." },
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
    button: "New knowledge base",
    title: "New knowledge base",
    description: "Upload documents to it next. You can change these settings any time.",
    submit: "Create",
    pending: "Creating…",
    signInTitle: "Sign in to create",
    signInDescription: "Knowledge bases belong to your account. We'll bring you right back.",
  },
  /** 主人的操作: 设置, 删除 */
  owner: {
    settings: "Settings",
    settingsTitle: "Knowledge base settings",
    save: "Save changes",
    saving: "Saving…",
    delete: "Delete",
    deleteLabel: "Delete knowledge base",
    deleteTitle: "Delete knowledge base",
    /** 删除确认: 前面是知识库名 (单独的小框), 这里是名字后面的半句 */
    deleteWithDocuments: (n: number) => ` and its ${n.toLocaleString("en-US")} document${n === 1 ? "" : "s"} will be deleted.`,
    deleteEmpty: " will be deleted.",
  },
  /** 知识库页的标签 */
  tabs: {
    label: "Knowledge base sections",
    documents: "Documents",
    ask: "Ask",
    learn: "Learn",
    indexing: "(indexing)",
    soon: "soon",
  },
  /** 知识库页的头部 */
  page: {
    back: "Back",
    publicEyebrow: "Public knowledge base",
    created: (date: string) => `created ${date}`,
    visitorAlert:
      "You're viewing someone else's public knowledge base. You can read its documents, but not ask questions or make changes.",
  },
};
