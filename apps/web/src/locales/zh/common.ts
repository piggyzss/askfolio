import type { Dictionary } from "..";

export const common: Dictionary["common"] = {
  meta: {
  description: "把文档变成答案。",
},
  header: {
  settings: "设置",
  signIn: "登录",
  signOut: "退出",
  phoneUser: (last4: string) => `用户 ${last4}`,
  switchLanguage: "Switch to English",
  toggleTheme: "切换深色模式",
},
};
