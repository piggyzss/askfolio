/**
 * 知识库详情页 —— 链路 A 前半段在页面上的入口。
 *
 * 和首页一样是 Server Component：服务端直接 await 两个接口，渲染好再给浏览器。
 * 只有需要浏览器能力的部分才拆成客户端组件：上传表单（要显示 action 返回的提示）、自动刷新（要定时器）。
 * 重试按钮只是一个普通 form + Server Action，不需要 JS 也能工作，所以留在服务端。
 *
 * 数据流：
 *   选文件 → 上传 → Server Action → FastAPI 存下来并入队 → 返回 pending
 *   → revalidatePath 让列表出现这条 pending 文档
 *   → AutoRefresh 每 2 秒 router.refresh()，直到没有 pending/processing
 *   → 后台 worker 处理完，下一次刷新看到 ready
 */

import Link from "next/link";
import { notFound } from "next/navigation";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Hairline } from "@/components/ui/hairline";
import { StatusPill } from "@/components/ui/status-pill";
import { ApiError, getKnowledgeBase, listDocuments } from "@/lib/api";
import { formatBytes, formatDate, plural } from "@/lib/format";
import { retryDocumentAction } from "./actions";
import { AutoRefresh } from "./auto-refresh";
import { UploadForm } from "./upload-form";

export default async function KnowledgeBasePage({ params }: { params: Promise<{ id: string }> }) {
  // Next.js 15 起 params 是 Promise，要 await
  const { id } = await params;

  let kb;
  try {
    kb = await getKnowledgeBase(id);
  } catch (e) {
    // 后端对「不存在」和「不是你的」都返回 404，前端统一渲染 404 页
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  const docs = await listDocuments(id);
  const inFlight = docs.items.some((d) => d.status === "pending" || d.status === "processing");
  const readyCount = docs.items.filter((d) => d.status === "ready").length;

  return (
    <>
      <Link href="/" className="text-sm font-medium text-graphite/70 transition hover:text-brand">
        ← All knowledge bases
      </Link>

      <section className="mt-10 animate-rise">
        <Eyebrow>Knowledge base</Eyebrow>
        <h1 className="mt-3 text-3xl leading-tight font-semibold tracking-[-0.025em] break-words text-ink">
          {kb.name}
        </h1>
        <p className="mt-2 font-mono text-xs text-graphite/70">
          {plural(docs.total, "document")} · {readyCount} ready · created {formatDate(kb.created_at)}
        </p>
        <UploadForm kbId={id} />
        <AutoRefresh active={inFlight} />
      </section>

      <section className="mt-16 md:mt-20">
        <Hairline />
        <div className="mt-6 grid gap-4 md:grid-cols-12 md:items-baseline">
          <Eyebrow className="md:col-span-4">Documents</Eyebrow>
          <div className="flex items-baseline justify-between md:col-span-8">
            <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">Indexed files</h2>
            {inFlight && <span className="text-sm font-medium text-brand">Indexing · auto-refreshing</span>}
          </div>
        </div>

        {docs.total > 0 ? (
          <ul className="mt-6 divide-y divide-ink/8 overflow-hidden rounded-lg bg-surface ring-1 ring-ink/8">
            {docs.items.map((doc) => (
              <li key={doc.id} className="flex items-center gap-4 px-5 py-4 md:px-6">
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-brand/10 font-mono text-xs text-brand uppercase">
                  {doc.filename.split(".").pop()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold text-ink">{doc.filename}</p>
                  <p className="mt-0.5 font-mono text-xs text-graphite/70">
                    {formatBytes(doc.size_bytes)}
                    {doc.char_count != null && ` · ${plural(doc.char_count, "char")}`} · {formatDate(doc.created_at)}
                  </p>
                  {doc.status === "failed" && (
                    <form action={retryDocumentAction.bind(null, id, doc.id)} className="mt-1 text-sm">
                      <span className="text-danger">{doc.error}</span>
                      <button type="submit" className="ml-3 font-medium text-graphite/70 transition hover:text-brand">
                        Retry
                      </button>
                    </form>
                  )}
                </div>
                <StatusPill status={doc.status} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-6 text-sm text-graphite/70">No documents yet — upload your first file above.</p>
        )}
      </section>
    </>
  );
}
