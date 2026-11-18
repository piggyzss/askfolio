/**
 * 普通页面 (首页, 知识库, 登录, 设置) 的外壳:
 *   网页      SiteChrome: 顶栏 + 内容区 + 页脚
 *   桌面 App  DesktopChrome: 紫色顶栏 + 左侧知识库列表 + 工作区 (User-Agent 里带 AskfolioDesktop, 见 lib/desktop-server.ts)
 * 桌面外壳是通用的框, 知识库列表在这里接上 (components 不依赖 features).
 */

import { DesktopChrome } from "@/components/layout/desktop-chrome";
import { SiteChrome } from "@/components/layout/site-chrome";
import { KnowledgeBaseSidebar } from "@/features/knowledge-base/components/desktop-nav";
import { listKnowledgeBases } from "@/lib/api/client";
import { getUserId } from "@/lib/auth/session";
import { desktopPlatform } from "@/lib/desktop-server";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const platform = await desktopPlatform();
  if (!platform) return <SiteChrome>{children}</SiteChrome>;

  // 侧栏的知识库列表: 取不到 (后端没开) 就是空的, 页面本身照常显示自己的错误
  const signedIn = (await getUserId()) !== null;
  const items = signedIn
    ? ((await listKnowledgeBases().catch(() => null))?.items ?? []).map((kb) => ({
        id: kb.id,
        name: kb.name,
        docs: kb.document_count,
        visibility: kb.visibility,
      }))
    : [];
  return (
    <DesktopChrome platform={platform} sidebar={signedIn && <KnowledgeBaseSidebar items={items} />}>
      {children}
    </DesktopChrome>
  );
}
