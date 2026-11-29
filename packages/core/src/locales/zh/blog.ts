import type { Dictionary } from "..";

export const blog: Dictionary["blog"] = {
  title: "博客",
  intro: "真正有用的学习方法，以及 Askfolio 怎么把它们用起来。",
  metaDescription: "关于主动回忆、间隔复习和用 AI 学习的文章，来自 Askfolio 团队。",
  empty: "还没有文章。",
  minutes: (n: number) => `阅读约 ${n} 分钟`,
  back: "全部文章",
  cta: {
    title: "用你自己的笔记试试",
    body: "Askfolio 把你的 PDF、Word 文档和课本照片变成练习：回答带出处，题目从你的笔记里出。",
    web: "在网页上使用",
  },
};
