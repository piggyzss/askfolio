import Link from "next/link";
import { MailIcon } from "@/components/ui/icons";
import { CONTACT_EMAIL } from "@/lib/contact";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { Wordmark } from "./wordmark";

const STACK = ["Next.js", "FastAPI", "MongoDB", "Claude"];

/**
 * 页脚: 品牌 · 联系 · 技术栈; 最下面一行是版权和三个公开页面 (隐私政策, 用户协议, 帮助与支持).
 * 只放真实存在的东西: 没有对应页面的链接不放, 不做 "看起来很满" 的假导航.
 */
export async function SiteFooter() {
  const d = await getT();
  const t = d.ui.footer;
  const links = [
    { href: routes.privacy, label: d.legal.links.privacy },
    { href: routes.terms, label: d.legal.links.terms },
    { href: routes.support, label: d.legal.links.support },
  ];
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
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="rounded-sm transition hover:text-ink focus-ring">
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}

function FooterHeading({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-xs tracking-[0.08em] text-graphite/80 uppercase">{children}</p>;
}
