import type { Dictionary } from "..";

/** 只有手机 App 用 (apps/mobile): 开屏, 欢迎页, 首页. 共用的 (登录方式, 错误, Learn 的状态) 在各自的文件里 */
export const mobile: Dictionary["mobile"] = {
  splash: { tagline: "读文档太慢？那就问它" },
  welcome: {
    eyebrow: "你的 AI 知识库",
    title: "把文档变成\n能问、能练的*知识*",
    sub: "回答句句有出处，题目都来自你的文档。",
    steps: [
      { name: "上传文件", desc: "Markdown、PDF、Word 都行" },
      { name: "提问", desc: "回答只来自你的文档，带出处" },
      { name: "做题", desc: "每个主题几道小题，对照原文" },
    ],
    phone: "手机号登录",
    privacy: "只保存登录需要的信息，不保存邮箱",
  },
  phone: { title: "手机号登录", back: "返回" },
  tabs: { learn: "学习", ask: "提问", library: "知识库", me: "我的" },
  home: {
    title: "学习",
    status: (unfinished, review, fresh) =>
      [unfinished && `${unfinished} 节没做完`, review && `${review} 节待巩固`, fresh && `${fresh} 节还没开始`].filter(Boolean).join(" · ") || "都学过了",
    nextUp: "下一节",
    questions: (n) => `${n} 题`,
    known: (known, total) => `熟悉 ${known} / ${total} 节`,
    start: "开始练习",
    mix: "混合练习",
    unfinished: (n, total) => `没做完 · 第 ${n} 题，共 ${total} 题`,
    continue: "继续",
    myLibraries: "我的知识库",
    all: (n) => `全部 ${n}`,
    percentKnown: (p) => `${p}% 熟悉`,
    noLibraries: "先在网页上建一个知识库、上传文件，再回来这里练习。",
    loadFailed: "没加载出来，下拉再试一次。",
  },
  soon: "马上就来",
  me: { signOut: "退出登录" },
};
