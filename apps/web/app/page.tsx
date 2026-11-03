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

import { Card } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Hairline } from "@/components/ui/hairline";
import { listKnowledgeBases } from "@/lib/api";
import { formatDate, plural } from "@/lib/format";
import { CreateForm } from "./create-form";

export default async function HomePage() {
  let data;
  let error: string | null = null;

  try {
    data = await listKnowledgeBases();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  return (
    <>
      <section className="animate-rise">
        <Eyebrow>AI knowledge base</Eyebrow>
        <h1 className="mt-4 max-w-[18ch] text-[clamp(2.25rem,4.4vw,3.25rem)] leading-[1.1] font-semibold tracking-[-0.03em] text-balance text-ink">
          Turn your documents into <span className="text-brand">answers</span>.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed">
          Create a knowledge base, upload your files, and Askfolio indexes them in the background. Search, citations and
          chat grow from here.
        </p>
        <div className="mt-8">
          <CreateForm />
        </div>
      </section>

      <section className="mt-16 md:mt-20">
        <Hairline />
        <div className="mt-6 grid gap-4 md:grid-cols-12 md:items-baseline">
          <Eyebrow className="md:col-span-4">Library</Eyebrow>
          <h2 className="flex items-baseline justify-between text-lg font-semibold tracking-[-0.01em] text-ink md:col-span-8">
            Your knowledge bases
            {data && <span className="font-mono text-xs font-normal text-graphite/70">{plural(data.total, "base")}</span>}
          </h2>
        </div>

        <div className="mt-6">
          {error ? (
            <div className="rounded-lg bg-danger/10 p-5 text-sm ring-1 ring-danger/20 md:p-6">
              <p className="font-semibold text-danger">Couldn&apos;t load knowledge bases</p>
              <p className="mt-2 font-mono text-xs break-all text-graphite/70">{error}</p>
              <p className="mt-3 text-graphite/70">
                Check, in order: is MongoDB running → is FastAPI up (curl $ATLAS_API_URL/health) → do ATLAS_API_URL and
                ATLAS_INTERNAL_API_KEY match?
              </p>
            </div>
          ) : data && data.total > 0 ? (
            <ul className="grid gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-3">
              {data.items.map((kb, i) => (
                <li key={kb.id}>
                  <Card href={`/kb/${kb.id}`} className="flex h-full min-h-36 flex-col">
                    <span className="font-mono text-xs text-brand">{String(data.total - i).padStart(2, "0")}</span>
                    <span className="mt-2 text-base font-semibold text-ink">{kb.name}</span>
                    <span className="mt-auto flex items-center justify-between pt-5 font-mono text-xs text-graphite/70">
                      {plural(kb.document_count, "doc")} · {formatDate(kb.created_at)}
                      <span className="font-sans text-sm transition group-hover:translate-x-0.5 group-hover:text-brand">→</span>
                    </span>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            <Card>
              <p className="text-base font-semibold text-ink">No knowledge bases yet</p>
              <p className="mt-1 text-sm text-graphite/70">Name one above to get started.</p>
            </Card>
          )}
        </div>
      </section>
    </>
  );
}
