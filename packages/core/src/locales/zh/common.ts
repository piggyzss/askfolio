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
  desktop: {
    knowledgeBases: "知识库",
    newKnowledgeBase: "新建知识库",
    search: "搜索知识库",
    noMatch: "没有匹配的知识库。",
    docs: (n) => `${n} 份文档`,
    private: "私有",
    public: "公开",
    newHint: "把资料放进来，就能提问和练习。",
    welcomeTitle: "从一个知识库开始",
    welcomeText: "新建一个知识库，上传文件，然后提问、练习。也可以从下面的想法开始。",
  },
};
