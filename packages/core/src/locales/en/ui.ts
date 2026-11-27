/** 基础组件里的固定文字 (弹窗按钮, 关闭, 复制...) 和页脚 */
export const ui = {
  cancel: "Cancel",
  back: "Back",
  confirm: "Confirm",
  working: "Working…",
  delete: "Delete",
  deleting: "Deleting…",
  close: "Close",
  dismiss: "Dismiss",
  copy: "Copy",
  copied: "Copied",
  loading: "Loading",
  // 页面数据没取到 (断网 / 后端出错): 一句话 + 「再试一次」
  loadFailed: "Couldn't load this. Check your connection and try again.",
  tryAgain: "Try again",
  optional: "Optional",
  // 文档状态 (StatusPill), 键和后端的 DocumentStatus 一致
  status: {
    pending: "Queued",
    processing: "Processing",
    ready: "Ready",
    failed: "Failed",
  },
  sourceDeleted: "This document was deleted",
  footer: {
    tagline: "Turn your documents into answers. Upload files to a library, then ask questions about them.",
    contact: "Contact",
    feedback: "Feedback and questions welcome.",
    builtWith: "Built with",
  },
};
