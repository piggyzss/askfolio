/** 全站共用: 页面元信息, 顶栏 */
export const common = {
  meta: {
  description: "Turn your documents into answers.",
},
  header: {
  docs: "Docs",
  settings: "Settings",
  signIn: "Sign in",
  signOut: "Sign out",
  // 手机号登录的用户没有名字: 显示手机尾号
  phoneUser: (last4: string) => `User ${last4}`,
  switchLanguage: "切换到中文",
  toggleTheme: "Toggle dark mode",
},
  /** 桌面 App 的外壳 (components/layout/desktop-chrome.tsx): 侧栏, 切换器, 还没有知识库时的欢迎页 */
  desktop: {
    knowledgeBases: "Libraries",
    newKnowledgeBase: "New library",
    search: "Search libraries",
    noMatch: "No library matches.",
    docs: (n: number) => (n === 1 ? "1 doc" : `${n} docs`),
    newHint: "Put your files in, then ask and practice.",
    welcomeTitle: "Start with a library",
    welcomeText: "Create one, upload your files, then ask and learn from them. Or start from an idea below.",
  },
};
