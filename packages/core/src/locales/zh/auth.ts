import type { Dictionary } from "..";

export const auth: Dictionary["auth"] = {
  continueWithGithub: "使用 GitHub 登录",
  or: "或",
  lastUsed: "上次使用",
  phone: {
    label: "手机号",
    prefix: "+86",
    placeholder: "请输入手机号",
    getCode: "获取验证码",
    resendIn: (seconds: number) => `${seconds} 秒后重发`,
    codeLabel: "验证码",
    codePlaceholder: "6 位验证码",
    submit: "登录",
    sent: "验证码已发送，5 分钟内有效。",
    invalidPhone: "请输入 11 位中国大陆手机号。",
    newAccount: "第一次用这个号码登录会自动创建账号。",
  },
  continueWithGoogle: "使用 Google 登录",
  continueWithApple: "通过 Apple 登录",
  login: {
    eyebrow: "欢迎",
    title: "登录 Askfolio",
    description: "你的知识库*只有你自己能看到*。选一种方式登录。",
    privacy: "我们只保存登录需要的信息：手机号，或 GitHub / Google 账号的名字和头像，不保存邮箱。不同的登录方式是不同的账号。",
  },
  finishInBrowser: "请在浏览器里完成登录，完成后这个窗口会自动登录。",
  errors: {
    OAuthAccountNotLinked: "这个邮箱已经用另一种方式登录过。请用第一次登录时的方式。",
    AccessDenied: "授权没有通过。请重试。",
    Configuration: "服务器还没有配置登录。",
    DesktopHandoff: "没能完成桌面端的登录，请重新登录。",
    failed: "登录失败。请重试。",
  },
};
