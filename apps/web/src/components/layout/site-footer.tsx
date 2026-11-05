import { MailIcon } from "@/components/ui/icons";
import { Wordmark } from "./wordmark";

const CONTACT_EMAIL = "doudou.lookstar@gmail.com";
const STACK = ["Next.js", "FastAPI", "MongoDB", "Claude"];

/**
 * 页脚：上面三栏（品牌 · 联系 · 技术栈），下面一条细线 + 版权。
 * 只放真实存在的东西：没有对应页面的链接不放，不做「看起来很满」的假导航。
 */
export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-canvas">
      <div className="mx-auto w-full max-w-5xl px-6 md:px-10">
        <div className="grid gap-10 py-12 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-6">
            <Wordmark />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-graphite">
              Turn your documents into answers. Upload files to a knowledge base, then ask questions about them.
            </p>
          </div>
          <div className="md:col-span-3">
            <FooterHeading>Contact</FooterHeading>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="mt-3 inline-flex items-center gap-2 rounded-md text-sm text-ink transition hover:text-brand focus-ring"
            >
              <MailIcon className="size-4 shrink-0 text-graphite" />
              <span className="break-all">{CONTACT_EMAIL}</span>
            </a>
            <p className="mt-2 text-sm text-graphite">Feedback and questions welcome.</p>
          </div>
          <div className="md:col-span-3">
            <FooterHeading>Built with</FooterHeading>
            {/* 手机上横排折行，免得四行把页脚拉得很长；桌面上竖排 */}
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-graphite md:block md:space-y-1.5">
              {STACK.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-6 text-xs text-graphite">
          <span>© {new Date().getFullYear()} Askfolio</span>
          <span className="font-mono">Private by default · public when you choose</span>
        </div>
      </div>
    </footer>
  );
}

function FooterHeading({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-xs tracking-[0.08em] text-graphite/80 uppercase">{children}</p>;
}
