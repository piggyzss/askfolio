import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { getT } from "@/lib/i18n-server";
import { PRICE, launchPriceActive } from "@/lib/marketing";
import { routes } from "@/lib/routes";
import { HeroCopy } from "../hero-copy";
import { AppStoreButton } from "./app-store-button";
import { LoopVideo } from "./loop-video";

/**
 * 没登录时首页的首屏 (落地页, 方案 B: docs/ideas/platform/landing-page.md):
 *   左: 和登录后共用的文案 (HeroCopy: 问句 → Just ask askfolio → tutor 标签 → 说明) + 「App Store 下载」+「在网页上用」→ 一行等宽小字 (设备 · 价格)
 *   右: 一部手机, 里面循环播放 9 秒的静音短片 (从竖屏宣传片里裁出的手机屏幕: 提问 → 带出处的回答 → 各节升级)
 * 手机上上下排: 文案在上, 手机在下.
 */
export async function LandingHero() {
  const t = (await getT()).home.landing;
  const launch = launchPriceActive() ? PRICE.launch : null;
  return (
    <section className="relative grid animate-rise gap-12 pt-2 md:grid-cols-12 md:items-center md:gap-10 md:pt-12">
      <div className="md:col-span-7">
        <HeroCopy
          actions={
            <>
              <div className="flex flex-wrap items-center gap-3">
                <AppStoreButton />
                <Link href={routes.login()} className={buttonClasses("secondary", "lg")}>
                  {t.useWeb}
                </Link>
              </div>
              <p className="mt-4 font-mono text-xs text-graphite">{t.note(launch)}</p>
            </>
          }
        />
      </div>
      <div className="relative flex justify-center md:col-span-5">
        {/* 光晕在手机后面 (每页一处); 手机上右边缘只伸到页面边距, 不撑出横向滚动 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-10 -z-10 aspect-square aura opacity-70 md:-inset-x-10"
        />
        {/* 手机外框: 固定深色 (viewer-backdrop 两种模式一样), 大圆角是在画一部手机, 不是界面的圆角档位 */}
        <div className="w-60 rounded-[2.5rem] bg-viewer-backdrop p-2 shadow-composer md:w-72 md:rounded-[2.75rem] md:p-2.5">
          <LoopVideo
            src="/assets/landing/hero-loop.mp4"
            poster="/assets/landing/hero-poster.jpg"
            label={t.heroVideo}
            className="block aspect-[540/1166] w-full rounded-[2rem] bg-canvas object-cover md:rounded-[2.25rem]"
          />
        </div>
      </div>
    </section>
  );
}
