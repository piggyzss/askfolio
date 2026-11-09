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
import { AnswerPreferences } from "@/features/settings/answer-preferences";
import { FreeTurns } from "@/features/settings/free-turns";
import { ModelParameters } from "@/features/settings/model-parameters";
import { OwnKey } from "@/features/settings/own-key";
import { Usage } from "@/features/settings/usage";
import { getLlmSettings, getUsage } from "@/lib/api/client";
import { loadPage } from "@/lib/api/load-page";
import { routes } from "@/lib/routes";

// 三个标签, 当前哪个记在地址里 (?tab=). 不带 tab (包括 "Open Settings" 这类链接) = 第一个: key 在那里
const TABS = [
  { id: "model", label: "Model & usage" },
  { id: "answers", label: "Answers" },
  { id: "parameters", label: "Parameters" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: requested } = await searchParams;
  const tab: Tab = TABS.find((t) => t.id === requested)?.id ?? "model";
  // 用量只有第一个标签用到, 其他标签不白请求; 两个请求互不依赖, 并发
  const [settings, usage] = await Promise.all([
    loadPage(getLlmSettings(), routes.settings),
    tab === "model" ? loadPage(getUsage(), routes.settings) : null,
  ]);

  return (
    <>
      <BackLink href={routes.home}>Back</BackLink>
      <section className="mt-8 animate-rise">
        <PageHeader eyebrow="Account" title="Settings" description="Choose which model answers your questions, and how it answers." />
      </section>

      <div className="mt-10">
        <LinkTabs
          label="Settings sections"
          current={tab}
          tabs={TABS.map((t) => ({ ...t, href: t.id === "model" ? routes.settings : `${routes.settings}?tab=${t.id}` }))}
        />
      </div>

      <TabPanel id={tab}>
        {tab === "model" && (
          <>
            <section className="mt-10">
              <SectionHeader title="Free answers" description="Answers from Askfolio's model, a few each day. No setup needed." />
              <div className="mt-5">
                <FreeTurns turns={settings.free_turns} />
              </div>
            </section>

            <section className="mt-14">
              <SectionHeader
                title="Your own model"
                description="Bring an API key from one of these providers. When free answers run out, Askfolio switches to it."
              />
              <div className="mt-5">
                <OwnKey settings={settings} />
              </div>
            </section>

            {usage && (
              <section className="mt-14">
                <SectionHeader
                  title="This month"
                  description={`Answers and tokens since ${monthStart(usage.since)}. Stopped answers aren't counted.`}
                />
                <div className="mt-5">
                  <Usage usage={usage} />
                </div>
              </section>
            )}
          </>
        )}

        {tab === "answers" && (
          <section className="mt-10">
            <SectionHeader title="Answers" description="How answers are written. Saved as you change them." />
            <div className="mt-5">
              <AnswerPreferences initial={settings.answer} />
            </div>
          </section>
        )}

        {tab === "parameters" && (
          <section className="mt-10">
            <SectionHeader
              title="Model parameters"
              description="Apply to both free answers and your own model. Saved as you change them."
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

// "Nov 1": 这个月从哪天算起 (UTC)
function monthStart(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(new Date(iso));
}
