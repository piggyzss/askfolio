/**
 * 普通页面 (首页, 知识库, 登录, 设置) 的外壳:
 *   网页      SiteChrome: 顶栏 + 内容区 + 页脚
 *   桌面 App  DesktopChrome: 紫色顶栏 + 左侧知识库列表 + 工作区 (User-Agent 里带 AskfolioDesktop, 见 lib/desktop-server.ts)
 * 桌面外壳是通用的框, 知识库列表在这里接上 (components 不依赖 features).
 * 登录后第一次进来 (还没回答「关于你」): 两种外壳里都弹「先认识一下你」(保存动作从这里交给 components).
 */

import { DesktopChrome } from "@/components/layout/desktop-chrome";
import { SiteChrome } from "@/components/layout/site-chrome";
import { KnowledgeBaseSidebar } from "@/features/knowledge-base/components/desktop-nav";
import { FirstVisitAboutYou } from "@/components/about-you/first-visit";
import { saveLearnerProfileAction } from "@/features/settings/actions";
import { getLearnerProfile, listKnowledgeBases } from "@/lib/api/client";
import { getUserId } from "@/lib/auth/session";
import { desktopPlatform } from "@/lib/desktop-server";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const platform = await desktopPlatform();
  const signedIn = (await getUserId()) !== null;
  // 关于你: 登录后还没回答 (也没跳过) → 弹「先认识一下你」. 取不到 (后端没开) 就不弹, 不影响页面
  const about = signedIn ? await getLearnerProfile().catch(() => null) : null;
  const firstVisit = about && !about.answered ? <FirstVisitAboutYou save={saveLearnerProfileAction} /> : null;
  if (!platform)
    return (
      <SiteChrome>
        {children}
        {firstVisit}
      </SiteChrome>
    );

  // 侧栏的知识库列表: 取不到 (后端没开) 就是空的, 页面本身照常显示自己的错误
  const items = signedIn
    ? ((await listKnowledgeBases().catch(() => null))?.items ?? []).map((kb) => ({
        id: kb.id,
        name: kb.name,
        docs: kb.document_count,
      }))
    : [];
  return (
    <DesktopChrome platform={platform} sidebar={signedIn && <KnowledgeBaseSidebar items={items} />}>
      {children}
      {firstVisit}
    </DesktopChrome>
  );
}
