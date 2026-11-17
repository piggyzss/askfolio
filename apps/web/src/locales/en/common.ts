/** 全站共用: 页面元信息, 顶栏 */
export const common = {
  meta: {
  description: "Turn your documents into answers.",
},
  header: {
  settings: "Settings",
  signIn: "Sign in",
  signOut: "Sign out",
  // 手机号登录的用户没有名字: 显示手机尾号
  phoneUser: (last4: string) => `User ${last4}`,
  switchLanguage: "切换到中文",
  toggleTheme: "Toggle dark mode",
},
};
