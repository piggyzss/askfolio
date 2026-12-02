import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { ArrowRightIcon } from "@/components/ui/icons";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

/**
 * 落地页「用 MCP 在 Claude Code / Cursor 里用你的知识库」, 链到文档站 /docs/mcp.
 * 左边: 小标题 MCP + 一句话 + 支持的客户端 + 按钮; 右边: 一段「助手调用 askfolio 的 search, 回答带出处」的终端示意.
 * 只在后端开关 features.mcp 开着时显示 (由 LandingSections 判断).
 */
export async function LandingConnect() {
  const t = (await getT()).home.landing.connect;
  return (
    <section className="mt-16 md:mt-24">
      <div className={`${panelClasses} grid gap-8 p-6 md:grid-cols-[1fr_1.15fr] md:items-center md:p-8`}>
        <div>
          <Eyebrow>{t.eyebrow}</Eyebrow>
          <h2 className="mt-3 text-2xl leading-snug font-normal tracking-[-0.02em] text-ink">{t.title}</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-graphite">{t.description}</p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {t.clients.map((c) => (
              <li key={c} className="rounded-full border border-line bg-canvas px-3 py-1 font-mono text-xs text-graphite">
                {c}
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <Link href={routes.docsPage("mcp")} className={buttonClasses("secondary", "md")}>
              {t.cta}
              <ArrowRightIcon className="size-4" />
            </Link>
          </div>
        </div>
        <div className="rounded-xl border border-line bg-canvas p-4 font-mono text-[13px] leading-6">
          <p className="text-ink">
            <span className="text-brand">&gt; </span>
            {t.demo.prompt}
          </p>
          <p className="mt-3 text-graphite">● {t.demo.call}</p>
          <p className="pl-4 text-graphite">⎿ {t.demo.source}</p>
          <p className="mt-3 text-ink">{t.demo.answer}</p>
        </div>
      </div>
    </section>
  );
}
