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
import { ApiError, type DocumentStatus, getKnowledgeBase, listDocuments } from "@/lib/api";
import { retryDocumentAction } from "./actions";
import { AutoRefresh } from "./auto-refresh";
import { UploadForm } from "./upload-form";

const STATUS_LABEL: Record<DocumentStatus, string> = {
  pending: "排队中",
  processing: "处理中",
  ready: "已就绪",
  failed: "失败",
};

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

  return (
    <main>
      <p className="muted">
        <Link href="/">← 全部知识库</Link>
      </p>
      <h1>{kb.name}</h1>
      <p className="muted">{kb.description || "上传 .md / .txt 文档，后台会自动索引"}</p>

      <UploadForm kbId={id} />
      <AutoRefresh active={inFlight} />

      {docs.total > 0 ? (
        <ul>
          {docs.items.map((doc) => (
            <li key={doc.id}>
              <div className="row">
                <strong>{doc.filename}</strong>
                <span className={`badge badge-${doc.status}`}>{STATUS_LABEL[doc.status]}</span>
              </div>
              <div className="muted">
                {(doc.size_bytes / 1024).toFixed(1)} KB
                {doc.char_count != null &&` · ${doc.char_count} 字`}
                {" · "}
                {new Date(doc.created_at).toLocaleString("zh-CN")}
              </div>
              {doc.status === "failed" && (
                <div className="row">
                  <span className="error-text">{doc.error}</span>
                  <form action={retryDocumentAction.bind(null, id, doc.id)} className="inline">
                    <button type="submit">重试</button>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">还没有文档，上面传一个试试</div>
      )}
    </main>
  );
}
