import type { Dictionary } from "..";

export const kb: Dictionary["kb"] = {
  browser: {
    title: "我的知识库",
    emptyHint: "你还没有知识库。不知道从哪开始？挑一个想法，我们帮你填好。",
    searchPlaceholder: "搜索名称或描述",
    searchLabel: "搜索我的知识库",
    noMatch: (query: string) => `没有找到和「${query}」相关的知识库。`,
  },
  documentsWord: () => "个文档",
  starter: {
    badge: "想法",
    ideas: [
      { name: "产品手册", description: "需求文档、规则和常见问题，团队总在问的都放这里。" },
      { name: "研究笔记", description: "论文、笔记和总结，想用提问的方式查找。" },
      { name: "课程资料", description: "正在上的课的讲义、阅读材料和作业。" },
    ],
  },
  form: {
    name: "名称",
    namePlaceholder: "比如：产品手册",
    description: "描述",
    descriptionPlaceholder: "里面放了什么？",
    cancel: "取消",
  },
  validation: {
    nameRequired: "请填写名称。",
    nameTooLong: "名称不能超过 80 个字符。",
    descriptionTooLong: "描述不能超过 500 个字符。",
    checkFields: "请检查填写的内容，再试一次。",
  },
  create: {
    button: "新建知识库",
    title: "新建知识库",
    description: "建好后就可以上传文档。这些设置以后随时能改。",
    submit: "创建",
    pending: "正在创建…",
    signInTitle: "登录后再创建",
    signInDescription: "知识库属于你的账号。登录后会直接回到这里。",
  },
  owner: {
    settings: "设置",
    settingsTitle: "知识库设置",
    save: "保存",
    saving: "正在保存…",
    delete: "删除",
    deleteLabel: "删除知识库",
    deleteTitle: "删除知识库",
    deleteWithDocuments: (n: number) => ` 和里面的 ${n} 个文档都会被删除。`,
    deleteEmpty: " 会被删除。",
  },
  tabs: {
    label: "知识库栏目",
    documents: "文档",
    ask: "提问",
    learn: "学习",
    indexing: "（正在建索引）",
  },
  page: {
    back: "返回",
    publicEyebrow: "公开知识库",
    created: (date: string) => `创建于 ${date}`,
    visitorAlert: "这是别人公开的知识库。你可以阅读里面的文档，但不能提问，也不能修改。",
  },
};
