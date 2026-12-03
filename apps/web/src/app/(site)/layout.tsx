/**
 * 普通页面 (首页, 知识库, 登录, 设置) 的外壳:
 *   网页      SiteChrome: 顶栏 + 内容区 + 页脚
 *   桌面 App  DesktopChrome: 紫色顶栏 + 左侧知识库列表 + 工作区 (User-Agent 里带 AskfolioDesktop, 见 lib/desktop-server.ts)
 * 桌面外壳是通用的框, 知识库列表在这里接上 (components 不依赖 features).
 * 登录后第一次进来 (还没回答「关于你」): 两种外壳里都弹「先认识一下你」(保存动作从这里交给 components).
 */

import { DesktopChrome } from "@/components/layout/desktop-chrome";
import { SiteChrome } from "@/components/layout/site-chrome";
import { listDocPages } from "@/features/docs/pages";
import { GlobalSearch } from "@/features/search/components/global-search";
import { getLocale } from "@/lib/i18n-server";
import { KnowledgeBaseSidebar } from "@/features/knowledge-base/components/desktop-nav";
import { FirstVisitAboutYou } from "@/components/about-you/first-visit";
import { agreeAiConsentAction, saveLearnerProfileAction } from "@/features/settings/actions";
import { AiConsentProvider } from "@/components/consent/ai-consent";
import { StarsDialogProvider } from "@/components/stars/stars-dialog";
import { loadStarsAction } from "@/features/stars/actions";
import { getFeatures } from "@/lib/features";
import { AI_CONSENT_VERSION, hasAiConsent } from "@askfolio/core/consent";
import { getAiConsent, getLearnerProfile, listKnowledgeBases } from "@/lib/api/client";
import { getUserId } from "@/lib/auth/session";
import { desktopPlatform } from "@/lib/desktop-server";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const platform = await desktopPlatform();
  const signedIn = (await getUserId()) !== null;
  // 顶栏搜索里的「使用说明」: 文档站的几页 (文档站关着时是空的), 搜索框在浏览器里按标题筛
  const help = (await listDocPages(await getLocale())).map((p) => ({ slug: p.slug, title: p.title, nav: p.nav, description: p.description }));
  // 关于你: 登录后还没回答 (也没跳过) → 弹「先认识一下你」. 取不到 (后端没开) 就不弹, 不影响页面
  const about = signedIn ? await getLearnerProfile().catch(() => null) : null;
  const firstVisit = about && !about.answered ? <FirstVisitAboutYou save={saveLearnerProfileAction} /> : null;
  // 用 AI 之前的同意 (记在账号上): 没登录不用问; 问不到 (后端没开) 就不拦, 交给后端照常处理
  const consented = signedIn ? hasAiConsent((await getAiConsent().catch(() => ({ version: AI_CONSENT_VERSION }))).version) : true;
  // 星星弹窗 (features.stars): 顶栏的胶囊、设置页、星星不够时都打开它, 所以包住整个外壳
  const stars = signedIn && (await getFeatures()).stars;
  const wrap = (shell: React.ReactNode) => (
    <AiConsentProvider given={consented} agree={agreeAiConsentAction}>
      {stars ? <StarsDialogProvider load={loadStarsAction}>{shell}</StarsDialogProvider> : shell}
    </AiConsentProvider>
  );
  if (!platform)
    return wrap(
      <SiteChrome search={<GlobalSearch help={help} />}>
        {children}
        {firstVisit}
      </SiteChrome>,
    );

  // 侧栏的知识库列表: 取不到 (后端没开) 就是空的, 页面本身照常显示自己的错误
  const items = signedIn
    ? ((await listKnowledgeBases().catch(() => null))?.items ?? []).map((kb) => ({
        id: kb.id,
        name: kb.name,
        docs: kb.document_count,
      }))
    : [];
  return wrap(
    <DesktopChrome platform={platform} sidebar={signedIn && <KnowledgeBaseSidebar items={items} />}>
      {children}
      {firstVisit}
    </DesktopChrome>,
  );
}
