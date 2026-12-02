/**
 * 站内所有路径的唯一来源: 链接 (<Link href>), 跳转 (redirect), 刷新缓存 (revalidatePath) 都从这里取.
 *
 * 路径散落成字符串的话, 哪天改一个路由 (比如 /kb/:id → /knowledge-bases/:id) 就得全局搜字符串, 漏一处也不报错;
 * 集中成函数之后只改这一个文件, 调用方由 TypeScript 检查.
 *
 * 例外: middleware.ts 的 matcher 必须是字面量 (Next.js 构建时静态读取), 不能引用这里.
 */

import type { KbTab } from "./kb-tab";

export const routes = {
  home: "/",
  /** 登录后回到首页并自动打开新建弹窗 (见 features/knowledge-base/components/new-knowledge-base.tsx) */
  homeWithCreate: "/?create=1",
  /** 登录页; 传 callbackUrl 时登录完回到那里 */
  login: (callbackUrl?: string) => (callbackUrl ? `/login?callbackUrl=${encodeURIComponent(callbackUrl)}` : "/login"),
  /** 公开页面 (不用登录): 隐私政策, 用户协议, 帮助与支持. App Store Connect 填的是这三个网址 */
  privacy: "/privacy",
  terms: "/terms",
  support: "/support",
  /** 博客 (公开): 列表页和一篇文章. 文章在 content/blog/<slug>.md */
  blog: "/blog",
  blogPost: (slug: string) => `/blog/${slug}`,
  /** 文档站 (公开): 目录页和一页文档. 正文在 content/docs/<语言>/<slug>.md */
  docs: "/docs",
  docsPage: (slug: string) => `/docs/${slug}`,
  /** 用户设置; 不带 tab = 第一个标签「个人资料」 */
  settings: "/settings",
  /** 设置页的「模型和用量」: 填 key 的地方 (Ask 出错时的 "Open Settings") */
  settingsModel: "/settings?tab=model",
  // 额度提示里「升级 Pro」去的地方. 订阅还没做, 这一页也还没有: 后端开关 features.upgrade_offer 打开之前必须先建好
  // (docs/ideas/platform/quota-notice.md). 开关关着时按钮不显示, 不会有人点到
  upgrade: "/upgrade",
  // 偏好页的 Learn 段 (题型, 每轮题数): Learn 首页的齿轮跳过来
  settingsLearn: "/settings?tab=preferences#learn",
  /** 设置页的「连接」: 个人访问令牌 (MCP); 不是 App 用户时扫码登录后回到这里 */
  settingsConnect: "/settings?tab=connect",
  knowledgeBase: (kbId: string) => `/kb/${kbId}`,
  // 公共知识库的目录 (?q= 搜索, ?tag= 标签); 一个公共库的页面就是普通的知识库页
  publicLibraries: "/public-libraries",
  /**
   * 知识库页的某个标签; 可以顺带: ask = 填进 Ask 提问框的话 (Learn 的 "Ask about this"),
   * quiz = 就这一问开一轮 Learn (Ask 的 "Quiz me on this"), report = 按这份学习报告开一轮自适应的
   */
  knowledgeBaseTab: (kbId: string, tab: KbTab, extra?: { ask?: string; quiz?: string; report?: string }) => {
    const params = new URLSearchParams({ tab, ...extra });
    return `/kb/${kbId}?${params}`;
  },
  /** 一个知识库的学习报告 (手动生成; 桌面 App 里同一页) */
  knowledgeBaseReport: (kbId: string) => `/kb/${kbId}/report`,
  /** 按样卷出题: 选样卷、确认格式、出卷 (exam/[examId] 是一套卷子: 作答或看分数) */
  knowledgeBaseExams: (kbId: string) => `/kb/${kbId}/exam`,
  /** 编程题: 出题入口; coding/[exerciseId] 是一道题 (写代码、在沙箱里跑测试) */
  knowledgeBaseCoding: (kbId: string) => `/kb/${kbId}/coding`,
  codingExercise: (kbId: string, id: string) => `/kb/${kbId}/coding/${id}`,
  /** 知识点图谱 (GraphRAG): 概念、关系、各组主题 */
  knowledgeBaseGraph: (kbId: string) => `/kb/${kbId}/graph`,
  /** 在图谱页上打开文档抽屉 (不离开图谱); range 同 document: 打开原文并高亮出处那一句. 链接同样用 replace */
  graphDocument: (kbId: string, docId: string, range?: { from: number; to: number }) =>
    `/kb/${kbId}/graph?doc=${docId}${range ? `&from=${range.from}&to=${range.to}` : ""}`,
  /** 间隔重复复习: 这个知识库今天到期的卡片 */
  knowledgeBaseReview: (kbId: string) => `/kb/${kbId}/review`,
  exam: (kbId: string, examId: string) => `/kb/${kbId}/exam/${examId}`,
  // 分享链接: 登录的人打开就加入成读者, 再跳到知识库 (app/(site)/share/[token])
  share: (token: string) => `/share/${token}`,
  /**
   * 在知识库页上打开文档抽屉; 带 range 时打开原文并高亮这一段 (回答里的引用点过来).
   * 链到这里的 <Link> 一律加 replace: 抽屉和标签页一样是页面上的一个视图, 不占浏览器历史.
   * 关抽屉也是 replace (去掉 ?doc); 如果打开用 push, 关掉之后历史里多一条一样的地址, 按一次后退什么都没变.
   * 所以后退直接离开这一页, 不是 "关掉抽屉"
   */
  document: (kbId: string, docId: string, range?: { from: number; to: number }) =>
    `/kb/${kbId}?doc=${docId}${range ? `&from=${range.from}&to=${range.to}` : ""}`,
  /** 单独一页看文档 (抽屉里 Preview 时的「Open in new tab」): 只有文档的预览, 周围深色 */
  documentView: (docId: string) => `/documents/${docId}`,
  /**
   * 桌面端登录的交接 (Route Handler, 见 app/desktop/ 和 docs/ideas/platform/multi-platform.md):
   * signIn   在系统浏览器里打开: 发起 GitHub / Google 登录, 登录完到 handoff
   * handoff  系统浏览器里已登录: 签一次性凭证, 跳回桌面 App 在本机开的端口
   * exchange 在桌面窗口里打开: 用凭证登录, 然后到 next
   */
  desktop: {
    signIn: (provider: "github" | "google", port: string, state: string, challenge: string) =>
      `/desktop/sign-in?${new URLSearchParams({ provider, port, state, code_challenge: challenge })}`,
    handoff: (port: string, state: string, challenge: string) =>
      `/desktop/handoff?${new URLSearchParams({ port, state, code_challenge: challenge })}`,
    exchange: (code: string, verifier: string, next: string) => `/desktop/exchange?${new URLSearchParams({ code, verifier, next })}`,
  },
  /**
   * 手机 App 的 GitHub / Google 登录 (Route Handler, 见 app/mobile/): App 用系统浏览器打开 signIn,
   * 登录完到 handoff, 要一个一次性登录码跳回 App (redirect_uri), App 再拿它去后端换令牌
   */
  mobile: {
    signIn: (provider: "github" | "google", codeChallenge: string, redirectUri: string) =>
      `/mobile/sign-in?${new URLSearchParams({ provider, code_challenge: codeChallenge, redirect_uri: redirectUri })}`,
    handoff: (codeChallenge: string, redirectUri: string) =>
      `/mobile/handoff?${new URLSearchParams({ code_challenge: codeChallenge, redirect_uri: redirectUri })}`,
  },
  /** 浏览器直接请求的 Route Handler */
  api: {
    ask: (kbId: string) => `/api/kb/${kbId}/ask`,
    /** 自适应的一轮: 后台准备下一步的推送 (SSE) */
    roundEvents: (roundId: string) => `/api/learn/rounds/${roundId}/events`,
    /** 知识库里文档状态的指纹 (自动刷新用: 变了才重新渲染整页) */
    documentStatus: (kbId: string) => `/api/kb/${kbId}/documents/status`,
    /** 原始文件 (PDF 用浏览器自带的阅读器看, Word 由前端取下来渲染) */
    documentFile: (docId: string) => `/api/documents/${docId}/file`,
  },
} as const;
