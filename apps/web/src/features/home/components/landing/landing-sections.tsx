import { panelClasses } from "@/components/ui/card";
import { Collapsible } from "@/components/ui/collapsible";
import { SectionHeader } from "@/components/ui/section-header";
import { CheckIcon } from "@/components/ui/icons";
import { getT } from "@/lib/i18n-server";
import { PRICE, launchPriceActive } from "@/lib/marketing";
import { getFeatures } from "@/lib/features";
import { AppStoreButton } from "./app-store-button";
import { LandingConnect } from "./landing-connect";

// 三个卖点的配图 (商店截图裁掉上面的大标题) 和底色; 文字在 locales 的 home.landing.features.items, 顺序一一对应
const FEATURES = [
  { img: "/assets/landing/feature-ask.webp", tile: "bg-art-butter/25" },
  { img: "/assets/landing/feature-explain.webp", tile: "bg-art-mint/25" },
  { img: "/assets/landing/feature-report.webp", tile: "bg-art-lilac/25" },
];

/**
 * 没登录时首页「How it works」下面的几段 (落地页): 宣传片 → 有什么不一样 → 价格 → 常见问题.
 * 区块之间只用留白分隔 (mt-16 md:mt-24), 和首页其他区块一致.
 */
export async function LandingSections() {
  const t = (await getT()).home.landing;
  const { mcp } = await getFeatures();
  const launch = launchPriceActive();
  return (
    <>
      <section className="mt-16 md:mt-24">
        <SectionHeader title={t.tour.title} description={t.tour.description} />
        <div className={`${panelClasses} mt-6 p-2 md:p-2.5`}>
          {/* 完整版宣传片 (有旁白): 不自动播放, 点了才下载 (preload="none"), 封面是宣传片的标题帧 */}
          <video
            src="/assets/landing/tour.mp4"
            poster="/assets/landing/tour-poster.jpg"
            aria-label={t.tour.video}
            controls
            playsInline
            preload="none"
            className="block aspect-video w-full rounded-xl bg-canvas"
          />
        </div>
      </section>

      <section className="mt-16 md:mt-24">
        <SectionHeader
          title={t.features.title}
          description={t.features.description}
        />
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {t.features.items.map((f, i) => (
            <li key={f.title} className={`${panelClasses} overflow-hidden`}>
              <div className={`h-64 overflow-hidden ${FEATURES[i].tile}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- 静态小图, 不需要 next/image 的处理 */}
                <img
                  src={FEATURES[i].img}
                  alt={f.alt}
                  loading="lazy"
                  className="mx-auto mt-5 w-[82%] rounded-xl shadow-composer"
                />
              </div>
              <div className="p-5">
                <h3 className="text-base font-medium text-ink">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-graphite">
                  {f.text}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {mcp && <LandingConnect />}

      <section className="mt-16 md:mt-24">
        <SectionHeader
          title={t.pricing.title}
          description={t.pricing.description}
        />
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className={`${panelClasses} p-6`}>
            {launch && (
              <span className="rounded-full border border-brand/20 bg-brand/8 px-3 py-1 text-xs font-medium text-brand">
                {t.pricing.launch}
              </span>
            )}
            <p className="mt-4 flex items-baseline gap-3">
              <span className="text-5xl font-light tracking-[-0.03em] text-ink">
                {launch ? PRICE.launch : PRICE.regular}
              </span>
              {launch && (
                <span className="text-xl text-graphite line-through">
                  {PRICE.regular}
                </span>
              )}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-graphite">
              {launch
                ? t.pricing.launchText(PRICE.regular)
                : t.pricing.regularText}
            </p>
            <div className="mt-6">
              <AppStoreButton />
            </div>
          </div>
          <ul className={`${panelClasses} divide-y divide-line px-6 py-2`}>
            {t.pricing.included.map((item) => (
              <li
                key={item}
                className="flex items-center gap-3 py-3 text-sm text-ink"
              >
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-ok/12 text-ok">
                  <CheckIcon className="size-3" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mt-16 md:mt-24">
        <SectionHeader title={t.faq.title} />
        <div
          className={`${panelClasses} mt-6 divide-y divide-line overflow-hidden px-3 py-1`}
        >
          {t.faq.items.map((item) => (
            <Collapsible
              key={item.q}
              summary={
                <span className="flex-1 py-1 text-base font-medium">
                  {item.q}
                </span>
              }
            >
              <p className="px-2 pb-4 text-sm leading-relaxed text-graphite">
                {item.a}
              </p>
            </Collapsible>
          ))}
        </div>
      </section>
    </>
  );
}
