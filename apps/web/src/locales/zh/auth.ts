import type { Dictionary } from "..";

export const auth: Dictionary["auth"] = {
  continueWithGithub: "使用 GitHub 登录",
  continueWithGoogle: "使用 Google 登录",
  login: {
    eyebrow: "欢迎",
    title: "登录 Askfolio",
    description: "你的知识库*只有你自己能看到*。选一种方式登录。",
    privacy: "我们只读取你的名字、邮箱和头像。GitHub 和 Google 账号互相独立，邮箱相同也不会合并。",
  },
  errors: {
    OAuthAccountNotLinked: "这个邮箱已经用另一种方式登录过。请用第一次登录时的方式。",
    AccessDenied: "授权没有通过。请重试。",
    Configuration: "服务器还没有配置登录。",
    failed: "登录失败。请重试。",
  },
};
