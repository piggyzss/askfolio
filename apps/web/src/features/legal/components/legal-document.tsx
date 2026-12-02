/**
 * 隐私政策 / 用户协议 / 支持页的排版: 标题 + 引言, 一节一个小标题和几段, 最后是更新日期和联系邮箱.
 * 文案在 locales 的 legal 里; 这三页不用登录 (App Store 审核、没注册的人都要能打开, 见 lib/auth/config.ts).
 */

import { MailIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { CONTACT_EMAIL } from "@askfolio/core/contact";
import { LEGAL_UPDATED } from "@/lib/contact";
import { getLocale, getT } from "@/lib/i18n-server";

type Section = { title: string; body: string[] };

export async function LegalDocument({
  title,
  intro,
  sections,
  showUpdated = true,
}: {
  title: string;
  intro: string;
  sections: Section[];
  showUpdated?: boolean;
}) {
  const [t, locale] = await Promise.all([getT().then((d) => d.legal), getLocale()]);
  const date = new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(LEGAL_UPDATED));

  return (
    <article className="mx-auto max-w-2xl animate-rise">
      <PageHeader title={title} description={intro} />
      <div className="mt-10 space-y-9">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-lg font-medium text-ink">{s.title}</h2>
            <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-graphite">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}
        <section className="border-t border-line pt-7">
          <h2 className="text-lg font-medium text-ink">{t.contact}</h2>
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="mt-3 inline-flex items-center gap-2 rounded-full text-[15px] text-ink transition hover:text-brand focus-ring"
          >
            <MailIcon className="size-4 shrink-0 text-graphite" />
            <span className="break-all">{CONTACT_EMAIL}</span>
          </a>
          {showUpdated && <p className="mt-4 text-sm text-graphite">{t.updated(date)}</p>}
        </section>
      </div>
    </article>
  );
}
