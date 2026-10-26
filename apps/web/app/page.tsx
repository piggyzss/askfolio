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

import Link from "next/link";
import { listKnowledgeBases } from "@/lib/api";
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
    <main>
      <h1>Atlas</h1>
      <p className="muted">AI 知识库平台 · Day 2 上传与异步索引</p>

      <CreateForm />

      {error ? (
        <div className="error">
          <strong>取数失败</strong>
          <br />
          <code>{error}</code>
          <br />
          <br />
          检查顺序：MongoDB 起了吗 → FastAPI 起了吗（
          <code>curl localhost:8000/health</code>）→ <code>lib/api.ts</code> 的 TODO 实现了吗
        </div>
      ) : data && data.total > 0 ? (
        <ul>
          {data.items.map((kb) => (
            <li key={kb.id}>
              <Link href={`/kb/${kb.id}`}>
                <strong>{kb.name}</strong>
              </Link>
              <div className="muted">
                {kb.document_count} 个文档 · {new Date(kb.created_at).toLocaleString("zh-CN")}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">还没有知识库，上面建一个试试</div>
      )}
    </main>
  );
}
