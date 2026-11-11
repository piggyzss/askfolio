/**
 * 记住知识库页文档侧栏是否收起的 cookie.
 *   页面 (app/kb/[id]/page.tsx, 服务端) 读它, 决定侧栏一开始是收起还是展开 (服务端就按它渲染, 不闪)
 *   kb-workspace.tsx (客户端) 点收起 / 展开时写它
 *   上传 Server Action 在空知识库传第一个文件时把它设成展开: 让用户看到新文档从 Queued 变成 Ready
 *
 * 单独一个文件, 放在 lib: 两个 feature 都要用 (feature 之间不互相导入);
 * 也不能放在 "use client" 的文件里给服务端用 - 服务端从客户端模块 import 到的不是值本身, 而是一个 "客户端引用".
 */
export const SIDEBAR_COOKIE = "askfolio-docs-sidebar";
