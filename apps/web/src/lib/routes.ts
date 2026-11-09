/**
 * 站内所有路径的唯一来源: 链接 (<Link href>), 跳转 (redirect), 刷新缓存 (revalidatePath) 都从这里取.
 *
 * 路径散落成字符串的话, 哪天改一个路由 (比如 /kb/:id → /knowledge-bases/:id) 就得全局搜字符串, 漏一处也不报错;
 * 集中成函数之后只改这一个文件, 调用方由 TypeScript 检查.
 *
 * 例外: middleware.ts 的 matcher 必须是字面量 (Next.js 构建时静态读取), 不能引用这里.
 */

export const routes = {
  home: "/",
  /** 登录后回到首页并自动打开新建弹窗 (见 features/knowledge-base/new-knowledge-base.tsx) */
  homeWithCreate: "/?create=1",
  /** 登录页; 传 callbackUrl 时登录完回到那里 */
  login: (callbackUrl?: string) => (callbackUrl ? `/login?callbackUrl=${encodeURIComponent(callbackUrl)}` : "/login"),
  /** 用户设置 (之后放 LLM 提供方, API key 等) */
  settings: "/settings",
  knowledgeBase: (kbId: string) => `/kb/${kbId}`,
  /** 在知识库页上打开文档抽屉 */
  document: (kbId: string, docId: string) => `/kb/${kbId}?doc=${docId}`,
  /** 浏览器直接请求的 Route Handler */
  api: {
    ask: (kbId: string) => `/api/kb/${kbId}/ask`,
  },
} as const;
