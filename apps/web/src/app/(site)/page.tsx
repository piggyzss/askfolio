/**
 * 首页 - 一个 Server Component.
 *
 * 没有 "use client", 所以这个组件只在服务端运行:
 *   - 它可以直接 await 取数, 不需要 useEffect + useState + loading 三件套
 *   - 它的代码**不会**进入客户端 bundle
 *   - 它里面用到的 API_URL 等服务端变量, 浏览器完全看不到
 *
 * 数据流 (从浏览器一路到数据库, 再回来):
 *   浏览器请求 /
 *     → Next.js 服务端渲染这个组件
 *       → listKnowledgeBases() 发 HTTP 请求到 FastAPI
 *         → FastAPI 依赖注入解析 X-User-Id, 调 repository
 *           → PyMongo 异步客户端查 MongoDB
 *         ← 返回 JSON
 *       → 组件渲染成 RSC Payload
 *     ← 浏览器收到 HTML + RSC Payload, hydrate 客户端组件
 */

import { Alert } from "@/components/ui/alert";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Rich } from "@/components/ui/rich";
import { WordmarkLetters } from "@/components/layout/wordmark";
import { getT } from "@/lib/i18n-server";
import { type PublicLibrary, getLearnOverview, getToday, listAddedLibraries, listKnowledgeBases, recentFiles, listSharedKnowledgeBases } from "@/lib/api/client";
import { LibraryProgressCard } from "@/features/learn/components/library-card";
import { AddedLibraries } from "@/features/public-libraries/components/added-libraries";
import { getFeatures } from "@/lib/features";
import { KnowledgeBaseGrid } from "@/features/knowledge-base/components/grid";
import { SectionHeader } from "@/components/ui/section-header";
import { getUserId } from "@/lib/auth/session";
import { TodayCard } from "@/features/learn/components/review/today-card";
import { AnswerPreview } from "@/features/home/components/answer-preview";
import { HowItWorks } from "@/features/home/components/how-it-works";
import { LandingHero } from "@/features/home/components/landing/landing-hero";
import { LandingSections } from "@/features/home/components/landing/landing-sections";
import { YourKnowledgeBases } from "@/features/knowledge-base/components/browser";
import { NewKnowledgeBase } from "@/features/knowledge-base/components/new-knowledge-base";
import { StarterGrid } from "@/features/knowledge-base/components/starter-grid";
import { desktopPlatform } from "@/lib/desktop-server";
import { routes } from "@/lib/routes";
import { redirect } from "next/navigation";

const IS_DEV = process.env.NODE_ENV === "development";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  // 首页对未登录用户开放: 没登录就不去后端取列表 (取了也只会是 401), 只展示介绍和 "新建" 入口
  const signedIn = (await getUserId()) !== null;
  // 桌面 App: 没有介绍页. 没登录去登录; 有知识库就打开最近的一个 (侧栏里切换); 一个都没有才显示欢迎页
  if (await desktopPlatform()) return <DesktopHome signedIn={signedIn} />;
  // 未登录时点 "新建" → 登录 → 带着 ?create=1 回到这里, 自动打开新建弹窗
  const { create } = await searchParams;
  const t = await getT();

  let mine;
  let shared;
  // 添加着的公共知识库 (首页「公共知识库」一组); 取不到就当没有, 不影响首页
  let libraries: PublicLibrary[] | null = null;
  let today = null;
  // 「你的知识库」每张卡片的学习进度 (Learn 总览, 每个知识库一个请求, 并行). 网页上的 Learn 只给 App 用户:
  // 拿不到的那张卡只写文档数
  let cards: Record<string, React.ReactNode> | undefined;
  // 加载失败时的原始错误: 只在开发环境显示 (线上不把内部细节给用户看, 异常本身照常进服务端日志)
  let error: { detail: string } | null = null;

  if (signedIn) {
    try {
      const features = await getFeatures();
      [mine, shared, today, libraries] = await Promise.all([
        listKnowledgeBases(),
        // 分享链接关着时不取「分享给你的」(后端也会拒绝)
        features.share_links ? listSharedKnowledgeBases() : null,
        // 「今天」取不到 (比如后端还没部署这个接口) 不影响首页
        getToday().catch(() => null),
        // 公共知识库关着时整组不显示 (null); 取不到也不影响首页
        features.public_libraries ? listAddedLibraries().catch(() => []) : null,
      ]);
      // 卡片上的文件名标签: 一次取完所有知识库的; 取不到就不放标签
      const [learn, files] = await Promise.all([
        Promise.all(mine.items.map((kb) => getLearnOverview(kb.id).catch(() => null))),
        recentFiles().catch(() => ({}) as Record<string, string[]>),
      ]);
      cards = Object.fromEntries(mine.items.map((kb, i) => [kb.id, <LibraryProgressCard key={kb.id} kb={kb} learn={learn[i]} files={files[kb.id]} />]));
    } catch (e) {
      console.error(e);
      error = { detail: e instanceof Error ? e.message : String(e) };
    }
  }

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 wallpaper"
      />
      {/* 没登录: 落地页的首屏 (App Store 下载 + 手机里的循环短片); 登录后: 原来的主视觉 (新建知识库) */}
      {!signedIn ? (
        <LandingHero />
      ) : (
        <section className="relative grid animate-rise gap-12 pt-2 md:grid-cols-12 md:items-stretch md:gap-10 md:pt-16">
          {/* 手机上右边缘只伸到页面边距 (-right-6 = px-6), 再往外会撑出横向滚动条 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -right-6 -z-10 aspect-square w-72 aura opacity-60 md:top-0 md:-right-10 md:w-[30rem] md:opacity-100"
          />
          <div data-hero className="md:col-span-7">
            <Eyebrow>{t.home.eyebrow}</Eyebrow>
            {/* 手机上字号跟着屏幕宽度走 (7.4vw): 英文 "Too much to read?" 一行放得下, 标题两行; 又比屏幕窄一截, 右边留出呼吸的空间.
              手机上的节奏: 标题和段落挨得近 (一组), 段落和按钮之间多留一点 (下一步动作) */}
            <h1
              data-hero-title
              className="mt-3.5 text-[clamp(1.75rem,7.4vw,2.25rem)] leading-[1.08] font-normal tracking-[-0.035em] text-ink md:mt-5 md:text-[clamp(2.5rem,4.8vw,3.75rem)] md:leading-[1.04]"
            >
              <Rich
                text={t.home.title}
                em="text-brand"
                slots={{ askfolio: <WordmarkLetters /> }}
              />
            </h1>
            {/* 手机上: 比标题窄, 字小一号, 行距松一点 - 和标题拉开层次; text-balance 让几行一样长, 最后一行不会只剩一两个词 */}
            <p
              data-lead
              className="mt-4 max-w-[19.5rem] text-[15px] leading-[1.7] font-light text-balance text-graphite md:mt-6 md:max-w-md md:text-lg md:leading-relaxed md:text-pretty"
            >
              <Rich text={t.home.lead[0]} />
              {/* 后半句另起一行: 前一句是 "放进来", 这一句是 "用起来" (问 → 学) */}
              <span className="mt-2 block md:mt-3">
                <Rich text={t.home.lead[1]} />
              </span>
            </p>
            <div className="mt-7 md:mt-8">
              <NewKnowledgeBase signedIn={signedIn} autoOpen={create === "1"} />
            </div>
          </div>
          {/* 手机上卡片紧跟在按钮下面 (上方留出 Folio 小人探头的位置) */}
          <div className="-mt-2 md:col-span-5 md:mt-0 md:pt-11">
            <AnswerPreview />
          </div>
        </section>
      )}

      {/* 还没开始用的人 (没登录 / 没有知识库) 先看四步说明; 已经在用的人直接看自己的列表 */}
      {(!signedIn || mine?.total === 0) && (
        <HowItWorks className="mt-16 md:mt-24" />
      )}

      {/* 落地页的其余部分 (宣传片、卖点、价格、常见问题): 只给没登录的人看 */}
      {!signedIn && <LandingSections />}

      {/* 未登录不展示列表: 知识库是私有的, 公开的也要登录后才能看.
          自己的知识库: 区块头右边是搜索框 (features/knowledge-base/components/browser.tsx) */}
      {signedIn && (
        <section className="mt-16 border-t border-line pt-10 md:mt-24 md:pt-14">
          {/* 今天到期的复习 + 后台 Agent 写的一句提醒 (没有到期的就不显示) */}
          {today && today.due_total > 0 && (
            <div className="mb-10">
              <TodayCard today={today} />
            </div>
          )}
          {error ? (
            <Alert title={t.home.loadError.title}>
              <p>{t.home.loadError.body}</p>
              {IS_DEV && (
                <>
                  <p className="mt-3 font-mono text-xs break-all">
                    {error.detail}
                  </p>
                  <p className="mt-2 text-xs">
                    Check, in order: is MongoDB running → is FastAPI up (curl
                    $ASKFOLIO_API_URL/health) → do ASKFOLIO_API_URL and
                    ASKFOLIO_INTERNAL_API_KEY match?
                  </p>
                </>
              )}
            </Alert>
          ) : (
            <YourKnowledgeBases items={mine?.items ?? []} cards={cards} />
          )}
        </section>
      )}

      {/* 公共知识库 (平台收录的开源文档): 添加着的 + 「浏览公共知识库」卡 */}
      {signedIn && !error && libraries && <AddedLibraries items={libraries} />}

      {/* 别人通过分享链接分享给我的 (docs/ideas/account/share-link.md): 没有就不显示这一块 */}
      {signedIn && shared && shared.total > 0 && (
        <section className="mt-14">
          <SectionHeader title={t.kb.share.sharedWithYou} />
          <div className="mt-6">
            <KnowledgeBaseGrid items={shared.items} />
          </div>
        </section>
      )}

      {/* 以前这里还有「别人公开的知识库」: 「私有 / 公开」在界面上收起来了, 见 docs/product/design-log.md */}
    </>
  );
}

async function DesktopHome({ signedIn }: { signedIn: boolean }) {
  if (!signedIn) redirect(routes.login());
  const first = (await listKnowledgeBases()).items[0];
  if (first) redirect(routes.knowledgeBase(first.id));
  const t = (await getT()).common.desktop;
  return (
    <section className="animate-rise">
      <h1 className="text-3xl tracking-[-0.025em] text-ink">
        {t.welcomeTitle}
      </h1>
      <p className="mt-2 max-w-lg text-graphite">{t.welcomeText}</p>
      <div className="mt-6">
        <NewKnowledgeBase signedIn />
      </div>
      <div className="mt-10">
        <StarterGrid />
      </div>
    </section>
  );
}
