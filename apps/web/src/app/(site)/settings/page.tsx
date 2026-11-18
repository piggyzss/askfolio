/**
 * 用户设置页: /settings (需要登录, middleware 会把没登录的人带去登录页).
 *
 * 三个标签 (地址里的 ?tab=, 见 TABS):
 *   Model & usage   Free answers (平台的 key, 每天几次) + Your own model (用户自己的 key)
 *                   + This month (这个月的用量, 免费回答 / 自己的 key 分开)
 *   Answers         回答的语言, 长度 (写进系统提示词)
 *   Parameters      temperature, 回答长度上限 (免费回答另有平台上限)
 * 规则在后端 (services/api/app/services/llm_access.py, ask.py), 这里只负责展示和提交.
 * 后三组改了就存, 没有保存按钮.
 */

import { BackLink } from "@/components/ui/back-link";
import { LinkTabs, TabPanel } from "@/components/ui/link-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { AnswerPreferences } from "@/features/settings/components/answer-preferences";
import { FreeTurns } from "@/features/settings/components/free-turns";
import { ModelParameters } from "@/features/settings/components/model-parameters";
import { OwnKey } from "@/features/settings/components/own-key";
import { Usage } from "@/features/settings/components/usage";
import { getLlmSettings, getUsage } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { getT } from "@/lib/i18n-server";
import { desktopPlatform } from "@/lib/desktop-server";
import { routes } from "@/lib/routes";

// 三个标签, 当前哪个记在地址里 (?tab=). 不带 tab (包括 "Open Settings" 这类链接) = 第一个: key 在那里.
// 标签文字在 settings.tabs 里
const TABS = ["model", "answers", "parameters"] as const;
type Tab = (typeof TABS)[number];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: requested } = await searchParams;
  const tab: Tab = TABS.find((id) => id === requested) ?? "model";
  const [t, desktop] = await Promise.all([getT().then((d) => d.settings), desktopPlatform()]);
  // 用量只有第一个标签用到, 其他标签不白请求; 两个请求互不依赖, 并发
  const [settings, usage] = await Promise.all([
    loadPage(getLlmSettings(), routes.settings),
    tab === "model" ? loadPage(getUsage(), routes.settings) : null,
  ]);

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
            href: id === "model" ? routes.settings : `${routes.settings}?tab=${id}`,
          }))}
        />
      </div>

      <TabPanel id={tab}>
        {tab === "model" && (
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

        {tab === "answers" && (
          <section className="mt-7">
            <SectionHeader title={t.sections.answers.title} description={t.sections.answers.description} />
            <div className="mt-5">
              <AnswerPreferences initial={settings.answer} />
            </div>
          </section>
        )}

        {tab === "parameters" && (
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
