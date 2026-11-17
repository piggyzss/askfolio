import { MailIcon } from "@/components/ui/icons";
import { getT } from "@/lib/i18n-server";
import { Wordmark } from "./wordmark";

const CONTACT_EMAIL = "doudou.lookstar@gmail.com";
const STACK = ["Next.js", "FastAPI", "MongoDB", "Claude"];

/**
 * 页脚: 品牌 · 联系 · 技术栈 + 版权.
 * 只放真实存在的东西: 没有对应页面的链接不放, 不做 "看起来很满" 的假导航.
 */
export async function SiteFooter() {
  const t = (await getT()).ui.footer;
  return (
    <footer className="border-t border-line bg-canvas">
      <div className="mx-auto w-full max-w-5xl px-6 md:px-10">
        <div className="flex flex-col gap-10 py-12 md:flex-row md:justify-between md:gap-12">
          <div>
            <Wordmark />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-graphite">{t.tagline}</p>
          </div>
          <div>
            <FooterHeading>{t.contact}</FooterHeading>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="mt-3 inline-flex items-center gap-2 rounded-full text-sm text-ink transition hover:text-brand focus-ring"
            >
              <MailIcon className="size-4 shrink-0 text-graphite" />
              <span className="break-all">{CONTACT_EMAIL}</span>
            </a>
            <p className="mt-2 text-sm text-graphite">{t.feedback}</p>
          </div>
          <div>
            <FooterHeading>{t.builtWith}</FooterHeading>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-graphite md:block md:space-y-1.5">
              {STACK.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-6 text-xs text-graphite">
          <span>© {new Date().getFullYear()} Askfolio</span>
          <span className="font-mono">{t.motto}</span>
        </div>
      </div>
    </footer>
  );
}

function FooterHeading({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-xs tracking-[0.08em] text-graphite/80 uppercase">{children}</p>;
}
