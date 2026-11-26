/**
 * 用户设置页: /settings (需要登录, middleware 会把没登录的人带去登录页).
 *
 * 六个标签 (地址里的 ?tab=, 见 TABS):
 *   Profile         昵称和头像 (上传照片 / 选一个 Folio), 改完页面顶部跟着换; 登录方式 (账号绑定); 最下面是注销账号
 *   Model & usage   Free answers (平台的 key, 每天几次) + Your own model (用户自己的 key)
 *                   + This month (这个月的用量, 免费回答 / 自己的 key 分开)
 *   Answers         回答的语言, 长度 (写进系统提示词)
 *   Parameters      temperature, 回答长度上限 (免费回答另有平台上限)
 *   Memory          Folio 记得的事: 记忆的开关、按类别列出 (能改能删)、现在整理 (app/modules/memory/)
 *   Connect         个人访问令牌: 让 Claude Code / Cursor 通过 MCP 查知识库 (services/api/app/mcp/server.py)
 * 规则在后端 (services/api/app/modules/settings/services/llm_access.py, ask.py), 这里只负责展示和提交.
 * 头像和后三组改了就存, 没有保存按钮; 昵称按「保存」.
 */

import { BackLink } from "@/components/ui/back-link";
import { LinkTabs, TabPanel } from "@/components/ui/link-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { DeleteAccount } from "@/features/settings/components/delete-account";
import { AnswerPreferences } from "@/features/settings/components/answer-preferences";
import { FreeTurns } from "@/features/settings/components/free-turns";
import { ModelParameters } from "@/features/settings/components/model-parameters";
import { OwnKey } from "@/features/settings/components/own-key";
import { ProfileForm } from "@/features/settings/components/profile-form";
import { Usage } from "@/features/settings/components/usage";
import {
  getLlmSettings,
  getProfile,
  getMemorySettings,
  getUsage,
  listAccessTokens,
  listKnowledgeBases,
  listMemories,
  listSignInMethods,
  MCP_URL,
} from "@/lib/api/client";
import { AccessTokens } from "@/features/settings/components/access-tokens";
import { Memories } from "@/features/settings/components/memories";
import { BIND_RESULT_COOKIE, type BindResult } from "@/lib/auth/bind";
import { SignInMethods } from "@/features/settings/components/sign-in-methods";
import { cookies } from "next/headers";
import { loadPage } from "@/lib/api/load-page";
import { getT } from "@/lib/i18n-server";
import { desktopPlatform } from "@/lib/desktop-server";
import { routes } from "@/lib/routes";

// 六个标签, 当前哪个记在地址里 (?tab=). 不带 tab (页面顶部的设置按钮) = 第一个「个人资料」;
// Ask 出错时的 "Open Settings" 要去填 key, 直接带 ?tab=model (routes.settingsModel).
// 标签文字在 settings.tabs 里
const TABS = ["profile", "model", "answers", "parameters", "memory", "connect"] as const;
type Tab = (typeof TABS)[number];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: requested } = await searchParams;
  const tab: Tab = TABS.find((id) => id === requested) ?? "profile";
  const [t, desktop] = await Promise.all([getT().then((d) => d.settings), desktopPlatform()]);
  // 每个标签只请求自己用到的: 资料只有「个人资料」用, 用量只有「模型和用量」用; 互不依赖, 并发
  const [profile, settings, usage, methods, tokens, memory] = await Promise.all([
    tab === "profile" ? loadPage(getProfile(), routes.settings) : null,
    tab === "profile" || tab === "connect" || tab === "memory" ? null : loadPage(getLlmSettings(), routes.settings),
    tab === "model" ? loadPage(getUsage(), routes.settings) : null,
    tab === "profile" ? loadPage(listSignInMethods(), routes.settings) : null,
    tab === "connect" ? loadPage(listAccessTokens(), routes.settings) : null,
    tab === "memory"
      ? loadPage(Promise.all([listMemories(), getMemorySettings(), listKnowledgeBases()]), routes.settings)
      : null,
  ]);
  // 绑定 GitHub / Google 授权回来的结果 (lib/auth/config.ts 写的, 组件显示一次就删)
  const bindResult = ((await cookies()).get(BIND_RESULT_COOKIE)?.value ?? null) as BindResult | null;

  return (
    <>
      {/* 桌面 App 里知识库在左侧栏, 不要 "‹ 返回" */}
      {!desktop && <BackLink href={routes.home}>{t.back}</BackLink>}
      <section className={`${desktop ? "" : "mt-5"} animate-rise`}>
        <PageHeader title={t.title} description={t.description} />
      </section>

      <div className="mt-7">
        <LinkTabs
          label={t.tabsLabel}
          current={tab}
          tabs={TABS.map((id) => ({
            id,
            label: t.tabs[id],
            href: id === "profile" ? routes.settings : `${routes.settings}?tab=${id}`,
          }))}
        />
      </div>

      <TabPanel id={tab}>
        {profile && (
          <section className="mt-7">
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
            <section className="mt-7">
              <SectionHeader title={t.sections.free.title} description={t.sections.free.description} />
              <div className="mt-5">
                <FreeTurns turns={settings.free_turns} />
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
          <section className="mt-7">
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
          <section className="mt-7">
            <SectionHeader title={t.sections.connect.title} description={t.sections.connect.description} />
            <div className="mt-5">
              <AccessTokens tokens={tokens} mcpUrl={MCP_URL} />
            </div>
          </section>
        )}

        {tab === "answers" && settings && (
          <section className="mt-7">
            <SectionHeader title={t.sections.answers.title} description={t.sections.answers.description} />
            <div className="mt-5">
              <AnswerPreferences initial={settings.answer} />
            </div>
          </section>
        )}

        {tab === "parameters" && settings && (
          <section className="mt-7">
            <SectionHeader
              title={t.sections.parameters.title}
              description={t.sections.parameters.description}
            />
            <div className="mt-5">
              <ModelParameters settings={settings} />
            </div>
          </section>
        )}
      </TabPanel>
    </>
  );
}
