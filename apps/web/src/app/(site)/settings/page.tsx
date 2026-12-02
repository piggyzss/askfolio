/**
 * 用户设置页: /settings (需要登录, middleware 会把没登录的人带去登录页).
 *
 * 左边分组导航 (窄屏换成顶部一排标签), 当前一项记在地址里 (?tab=, 见 TABS):
 *   Account
 *     Profile         昵称和头像 (上传照片 / 选一个 Folio), 改完页面顶部跟着换; 登录方式 (账号绑定); 最下面是注销账号
 *     Model & usage   Free answers (平台的 key, 每天几次) + Your own model (用户自己的 key)
 *                     + This month (这个月的用量, 免费回答 / 自己的 key 分开)
 *   Study
 *     Preferences     按模块分两段 (导航里挂着两个页内锚点):
 *                       Ask    回答长度 (写进系统提示词) + 收起来的「高级」: temperature, 回答长度上限 (只影响回答)
 *                       Learn  题型, 每轮几道题 (每个人一份, 所有知识库通用; 后端 learn 模块的学习设置)
 *     Memory          Folio 记得的事: 记忆的开关、按类别列出 (能改能删)、现在整理 (app/modules/memory/)
 *     Connect         个人访问令牌: 让 Claude Code / Cursor 通过 MCP 查知识库 (后端开关 features.mcp 开了才显示, lib/features.ts);
 *                     只给 App 用户: 后端回 4030503 时整块换成解锁说明 (ConnectLocked)
 * 规则在后端 (services/api/app/modules/settings/services/llm_access.py, ask.py), 这里只负责展示和提交.
 * 头像和偏好改了就存, 没有保存按钮; 昵称按「保存」.
 */

import Link from "next/link";
import { textLinkClasses } from "@/components/ui/button";
import { getFeatures } from "@/lib/features";
import { BackLink } from "@/components/ui/back-link";
import { Collapsible } from "@/components/ui/collapsible";
import { LinkTabs, TabPanel } from "@/components/ui/link-tabs";
import { SideNav } from "@/components/ui/side-nav";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { DeleteAccount } from "@/features/settings/components/delete-account";
import { AboutYou } from "@/features/settings/components/about-you";
import { AnswerPreferences } from "@/features/settings/components/answer-preferences";
import { FreeTurns } from "@/features/settings/components/free-turns";
import { StarBalanceCard } from "@/features/settings/components/star-balance";
import { LearnPreferences } from "@/features/settings/components/learn-preferences";
import { ModelParameters } from "@/features/settings/components/model-parameters";
import { OwnKey } from "@/features/settings/components/own-key";
import { ProfileForm } from "@/features/settings/components/profile-form";
import { Usage } from "@/features/settings/components/usage";
import {
  getLearnerProfile,
  getLearnSettings,
  getLlmSettings,
  getProfile,
  getMemorySettings,
  getUsage,
  getStars,
  listAccessTokens,
  listKnowledgeBases,
  listMemories,
  listSignInMethods,
  MCP_URL,
} from "@/lib/api/client";
import { AccessTokens } from "@/features/settings/components/access-tokens";
import { ConnectLocked } from "@/features/settings/components/connect-locked";
import { isApiError, ErrorCode } from "@askfolio/core/api";
import { Memories } from "@/features/settings/components/memories";
import { BIND_RESULT_COOKIE, type BindResult } from "@/lib/auth/bind";
import { SignInMethods } from "@/features/settings/components/sign-in-methods";
import { cookies } from "next/headers";
import { loadPage } from "@/lib/api/load-page";
import { getT } from "@/lib/i18n-server";
import { desktopPlatform } from "@/lib/desktop-server";
import { routes } from "@/lib/routes";

// 当前哪一项记在地址里 (?tab=). 不带 tab (页面顶部的设置按钮) = 第一个「个人资料」;
// Ask 出错时的 "Open Settings" 要去填 key, 直接带 ?tab=model (routes.settingsModel).
// 文字在 settings.tabs / settings.navGroups 里
const GROUPS = [
  { id: "account", tabs: ["profile", "model"] },
  { id: "study", tabs: ["preferences", "memory", "connect"] },
] as const;
type Tab = (typeof GROUPS)[number]["tabs"][number];
// 以前的地址 (Answers / Parameters 两个标签, 2026-11-27 并进 Preferences)
const MOVED: Record<string, Tab> = { answers: "preferences", parameters: "preferences" };
const hrefOf = (id: Tab) => (id === "profile" ? routes.settings : `${routes.settings}?tab=${id}`);

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: asked } = await searchParams;
  // 「连接」(MCP) 还没在真的客户端里验证过, 线上先不显示 (后端开关 features.mcp)
  const { mcp, stars: starsOn } = await getFeatures();
  const visible = (id: Tab) => id !== "connect" || mcp;
  const VISIBLE_TABS = GROUPS.flatMap((g) => g.tabs).filter(visible);
  const requested = (asked && MOVED[asked]) ?? asked;
  const tab: Tab = VISIBLE_TABS.find((id) => id === requested) ?? "profile";
  const [dict, desktop] = await Promise.all([getT(), desktopPlatform()]);
  const t = dict.settings;
  // 每个标签只请求自己用到的: 资料只有「个人资料」用, 用量只有「模型和用量」用; 互不依赖, 并发
  const [profile, settings, usage, methods, tokens, memory, learn, about] = await Promise.all([
    tab === "profile" ? loadPage(getProfile(), routes.settings) : null,
    tab === "profile" || tab === "connect" || tab === "memory" ? null : loadPage(getLlmSettings(), routes.settings),
    tab === "model" ? loadPage(getUsage(), routes.settings) : null,
    tab === "profile" ? loadPage(listSignInMethods(), routes.settings) : null,
    tab === "connect" ? loadPage(tokensOrLocked(), routes.settings) : null,
    tab === "memory"
      ? loadPage(Promise.all([listMemories(), getMemorySettings(), listKnowledgeBases()]), routes.settings)
      : null,
    tab === "preferences" ? loadPage(getLearnSettings(), routes.settings) : null,
    // 关于你: 取不到就不显示这一节 (不挡着别的设置)
    tab === "preferences" ? getLearnerProfile().catch(() => null) : null,
  ]);
  // 星星 (features.stars): 「模型和用量」里代替「免费回答」; 取不到就还显示原来那张
  const stars = tab === "model" && starsOn ? await getStars().catch(() => null) : null;
  // 绑定 GitHub / Google 授权回来的结果 (lib/auth/config.ts 写的, 组件显示一次就删)
  const bindResult = ((await cookies()).get(BIND_RESULT_COOKIE)?.value ?? null) as BindResult | null;

  return (
    <>
      {/* 桌面 App 里知识库在左侧栏, 不要 "‹ 返回" */}
      {!desktop && <BackLink href={routes.home}>{t.back}</BackLink>}
      <section className={`${desktop ? "" : "mt-5"} animate-rise`}>
        <PageHeader title={t.title} description={t.description} />
      </section>

      {/* 窄屏: 顶部一排标签; md 以上: 左边分组导航 */}
      <div className="mt-7 md:hidden">
        <LinkTabs
          label={t.tabsLabel}
          current={tab}
          tabs={VISIBLE_TABS.map((id) => ({ id, label: t.tabs[id], href: hrefOf(id) }))}
        />
      </div>

      <div className="md:mt-8 md:grid md:grid-cols-[180px_1fr] md:gap-10">
        <div className="hidden md:block">
          <SideNav
            label={t.tabsLabel}
            current={tab}
            groups={GROUPS.map((g) => ({
              label: t.navGroups[g.id],
              items: g.tabs.filter(visible).map((id) => ({
                id,
                label: t.tabs[id],
                href: hrefOf(id),
                anchors:
                  id === "preferences"
                    ? [
                        { id: "ask", label: t.anchors.ask },
                        { id: "learn", label: t.anchors.learn },
                      ]
                    : undefined,
              })),
            }))}
          />
        </div>

      <TabPanel id={tab}>
        {profile && (
          <section className="mt-7 md:mt-0">
            <SectionHeader title={t.sections.profile.title} description={t.sections.profile.description} />
            <div className="mt-5">
              <ProfileForm initial={profile} />
            </div>
          </section>
        )}

        {methods && (
          <section className="mt-10">
            <SectionHeader title={t.sections.signIn.title} description={t.sections.signIn.description} />
            <div className="mt-5">
              <SignInMethods methods={methods} result={bindResult} />
            </div>
          </section>
        )}

        {profile && (
          <section className="mt-10">
            <SectionHeader title={t.sections.account.title} description={t.sections.account.description} />
            <div className="mt-4">
              <DeleteAccount />
            </div>
          </section>
        )}

        {tab === "model" && settings && (
          <>
            <section className="mt-7 md:mt-0">
              <SectionHeader title={stars ? dict.stars.name : t.sections.free.title} description={stars ? undefined : t.sections.free.description} />
              <div className="mt-5">
                {stars ? <StarBalanceCard balance={stars} /> : <FreeTurns turns={settings.free_turns} />}
              </div>
            </section>

            <section className="mt-8">
              <SectionHeader
                title={t.sections.ownModel.title}
                description={t.sections.ownModel.description}
              />
              <div className="mt-5">
                <OwnKey settings={settings} />
              </div>
            </section>

            {usage && (
              <section className="mt-8">
                <SectionHeader
                  title={t.sections.month.title}
                  description={t.sections.month.description(usage.since)}
                />
                <div className="mt-5">
                  <Usage usage={usage} />
                </div>
              </section>
            )}
          </>
        )}

        {memory && (
          <section className="mt-7 md:mt-0">
            <SectionHeader title={t.sections.memory.title} description={t.sections.memory.description} />
            <div className="mt-5">
              <Memories
                memories={memory[0]}
                settings={memory[1]}
                kbNames={Object.fromEntries(memory[2].items.map((kb) => [kb.id, kb.name]))}
              />
            </div>
          </section>
        )}

        {tokens && (
          <section className="mt-7 md:mt-0">
            <SectionHeader
              title={t.sections.connect.title}
              description={
                <>
                  {t.sections.connect.description}{" "}
                  <Link href={routes.docsPage("mcp")} className={textLinkClasses}>
                    {t.connect.guide}
                  </Link>
                </>
              }
            />
            <div className="mt-5">
              {tokens === LOCKED ? <ConnectLocked /> : <AccessTokens tokens={tokens} mcpUrl={MCP_URL} />}
            </div>
          </section>
        )}

        {tab === "preferences" && settings && (
          <>
            {about && (
              <section id="about-you" className="mt-7 scroll-mt-24 md:mt-0">
                <SectionHeader title={dict.learnerProfile.section} description={dict.learnerProfile.sectionHint} />
                <div className="mt-5">
                  <AboutYou initial={about} />
                </div>
              </section>
            )}
            <section id="ask" className={`scroll-mt-24 ${about ? "mt-12" : "mt-7 md:mt-0"}`}>
              <SectionHeader title={t.sections.answers.title} description={t.sections.answers.description} />
              <div className="mt-5">
                <AnswerPreferences initial={settings.answer} />
              </div>
              {/* temperature 和回答长度上限: 只影响回答, 大多数人用不着, 收起来 */}
              <div className="mt-3">
                <Collapsible summary={<span className="flex-1 text-graphite">{t.sections.parameters.title}</span>}>
                  <p className="px-2 pb-3 text-sm text-graphite">{t.sections.parameters.description}</p>
                  <ModelParameters settings={settings} />
                </Collapsible>
              </div>
            </section>

            {learn && (
              <section id="learn" className="mt-12 scroll-mt-24">
                <SectionHeader title={t.sections.learn.title} description={t.sections.learn.description} />
                <div className="mt-5">
                  <LearnPreferences initial={learn} />
                </div>
              </section>
            )}
          </>
        )}
      </TabPanel>
      </div>
    </>
  );
}

// 连接 AI 工具只给 App 用户: 后端说「需要 App」时换成解锁说明. 其他错误照常交给 loadPage
const LOCKED = "locked" as const;

async function tokensOrLocked() {
  try {
    return await listAccessTokens();
  } catch (e) {
    if (isApiError(e, ErrorCode.ACCESS_TOKEN_REQUIRES_APP)) return LOCKED;
    throw e;
  }
}
