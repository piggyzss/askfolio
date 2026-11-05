/**
 * 首页 —— 一个 Server Component。
 *
 * 没有 "use client"，所以这个组件只在服务端运行：
 *   - 它可以直接 await 取数，不需要 useEffect + useState + loading 三件套
 *   - 它的代码**不会**进入客户端 bundle
 *   - 它里面用到的 API_URL 等服务端变量，浏览器完全看不到
 *
 * 数据流（今天要在脑子里走通的那条线）：
 *   浏览器请求 /
 *     → Next.js 服务端渲染这个组件
 *       → listKnowledgeBases() 发 HTTP 请求到 FastAPI
 *         → FastAPI 依赖注入解析 X-User-Id，调 repository
 *           → Motor 查 MongoDB
 *         ← 返回 JSON
 *       → 组件渲染成 RSC Payload
 *     ← 浏览器收到 HTML + RSC Payload，hydrate 客户端组件
 */

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/ui/section-header";
import { Eyebrow } from "@/components/ui/eyebrow";
import { type KnowledgeBase, listKnowledgeBases, listPublicKnowledgeBases } from "@/lib/api/client";
import { getUserId } from "@/lib/auth/session";
import { AnswerPreview } from "@/features/home/answer-preview";
import { KnowledgeBaseGrid } from "@/features/knowledge-base/grid";
import { NewKnowledgeBase } from "@/features/knowledge-base/new-knowledge-base";
import { StarterGrid } from "@/features/knowledge-base/starter-grid";

const IS_DEV = process.env.NODE_ENV === "development";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ create?: string }> }) {
  // 首页对未登录用户开放：没登录就不去后端取列表（取了也只会是 401），只展示介绍和「新建」入口
  const signedIn = (await getUserId()) !== null;
  // 未登录时点「新建」→ 登录 → 带着 ?create=1 回到这里，自动打开新建弹窗
  const { create } = await searchParams;

  let mine;
  let others: KnowledgeBase[] = [];
  // 加载失败时的原始错误：只在开发环境显示（线上不把内部细节给用户看，异常本身照常进服务端日志）
  let error: { detail: string } | null = null;

  if (signedIn) {
    try {
      // 两个列表互不依赖，并发取
      const [own, pub] = await Promise.all([listKnowledgeBases(), listPublicKnowledgeBases()]);
      mine = own;
      others = pub.items;
    } catch (e) {
      console.error(e);
      error = { detail: e instanceof Error ? e.message : String(e) };
    }
  }

  return (
    <>
      {/* 背景纹理（只在首页）：public/patterns/wallpaper.svg，由一张 PNG 壁纸矢量化而来，放大不糊。
          平铺：去掉了原图边缘被切断的图标，可以无缝重复。平铺单元宽 560px（手机 400px），
          图标约为原图的 0.6 倍 —— 想让图标再大 / 再小，只改这两个宽度。
          内容滚动时纹理不动；-z-10 放在所有内容后面，白色卡片会盖住它。
          径向遮罩：主视觉（左右两栏）所在区域纹理淡出，只在四周露出 —— 线条从文字底下穿过会影响阅读。
          手机上文字占满宽度，遮罩更宽 */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[url('/patterns/wallpaper.svg')] bg-[length:400px_auto] bg-top md:bg-[length:560px_auto] [mask-image:radial-gradient(ellipse_140%_50%_at_50%_36%,transparent_58%,black_92%)] md:[mask-image:radial-gradient(ellipse_72%_58%_at_50%_40%,transparent_62%,black_96%)]"
      />
      <section className="grid animate-rise gap-12 pt-8 md:grid-cols-12 md:items-stretch md:gap-10 md:pt-16">
        <div className="md:col-span-7">
          <Eyebrow>AI knowledge base</Eyebrow>
          <h1 className="mt-5 text-[clamp(2.5rem,4.8vw,3.75rem)] leading-[1.04] font-normal tracking-[-0.035em] text-ink">
            Turn your documents
            <br />
            into <span className="text-brand">answers.</span>
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed font-light text-pretty text-graphite">
            Create a knowledge base and <span className="text-ink">upload your files</span>. Askfolio indexes them in the
            background, so you can <span className="text-ink">ask questions and get answers</span> in seconds.
          </p>
          <div className="mt-8">
            <NewKnowledgeBase signedIn={signedIn} autoOpen={create === "1"} />
          </div>
        </div>
        <div className="hidden md:col-span-5 md:block md:pt-11">
          <AnswerPreview />
        </div>
      </section>

      {/* 未登录不展示列表：知识库是私有的，公开的也要登录后才能看 */}
      {signedIn && (
        <section className="mt-20 border-t border-line pt-12 md:mt-24 md:pt-14">
          <SectionHeader
            title="Your knowledge bases"
            badges={!!mine?.total && <Badge mono>{mine.total}</Badge>}
            description={
              mine?.total === 0 &&
              "You don't have any yet. Not sure where to start? Pick an idea and we'll fill in the details."
            }
          />
          <div className="mt-6">
            {error ? (
              <Alert title="Couldn't load your knowledge bases">
                <p>Something went wrong on our side. Refresh the page to try again.</p>
                {IS_DEV && (
                  <>
                    <p className="mt-3 font-mono text-xs break-all">{error.detail}</p>
                    <p className="mt-2 text-xs">
                      Check, in order: is MongoDB running → is FastAPI up (curl $ASKFOLIO_API_URL/health) → do
                      ASKFOLIO_API_URL and ASKFOLIO_INTERNAL_API_KEY match?
                    </p>
                  </>
                )}
              </Alert>
            ) : mine && mine.total > 0 ? (
              <KnowledgeBaseGrid items={mine.items} />
            ) : (
              <StarterGrid />
            )}
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section className="mt-16">
          <SectionHeader
            title="Public knowledge bases"
            badges={<Badge mono>{others.length}</Badge>}
            description="Shared by other people. You can read them, but not edit."
          />
          <div className="mt-6">
            <KnowledgeBaseGrid items={others} />
          </div>
        </section>
      )}
    </>
  );
}
