import type { Dictionary } from "..";

export const ui: Dictionary["ui"] = {
  cancel: "取消",
  back: "返回",
  confirm: "确认",
  working: "处理中…",
  delete: "删除",
  deleting: "删除中…",
  close: "关闭",
  dismiss: "关闭",
  copy: "复制",
  copied: "已复制",
  loading: "加载中",
  optional: "选填",
  visibility: {
    public: "公开",
    private: "私有",
  },
  status: {
    pending: "排队中",
    processing: "处理中",
    ready: "已就绪",
    failed: "失败",
  },
  sourceDeleted: "这个文档已被删除",
  footer: {
    tagline: "把文档变成答案。把文件上传到知识库，再就里面的内容提问。",
    contact: "联系",
    feedback: "欢迎反馈和提问。",
    builtWith: "技术栈",
    motto: "默认私有 · 由你决定是否公开",
  },
};
