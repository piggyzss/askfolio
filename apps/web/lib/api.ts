/**
 * 后端 API 客户端。
 *
 * 这个文件只在**服务端**运行（Server Components 和 Server Actions 里调用）。
 * 所以它可以安全地读 process.env.ATLAS_API_URL 这种不带 NEXT_PUBLIC_ 前缀的变量，
 * 以后换成真鉴权时也可以在这里读 httpOnly cookie —— 浏览器永远看不到这些。
 *
 * D2 之后这个文件会被 openapi-typescript 生成的客户端取代，
 * 今天先手写一遍，这样你知道生成器到底帮你省了什么。
 */

const API_URL = process.env.ATLAS_API_URL ?? "http://localhost:8000";

// 认证的替身。D1 不做登录，固定一个 demo 用户。
const DEMO_USER_ID = "demo-user";

export type KnowledgeBase = {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  document_count: number;
  created_at: string;
};

export type Page<T> = {
  items: T[];
  total: number;
};

function headers(): HeadersInit {
  return {
    "Content-Type": "application/json",
    "X-User-Id": DEMO_USER_ID,
  };
}

/**
 * 拉取当前用户的知识库列表。
 *
 * 两个值得记住的点：
 *
 * 1. fetch 在 HTTP 500 时**不会** reject。只有网络层失败（DNS、连接被拒、超时）
 *    才会抛。服务端返回 4xx/5xx 时 fetch 认为「我成功拿到了一个响应」，
 *    所以必须自己检查 res.ok —— 漏掉这一步，错误会以「undefined 不是对象」
 *    的形式在几层之外炸出来，特别难查。
 *
 * 2. cache: "no-store" 表示每次请求都真去后端取。Next.js 15 的 fetch 默认就不缓存，
 *    但显式写出来更清楚。D9 讲缓存层次时会回来改这里，看不同策略下页面行为怎么变。
 */
export async function listKnowledgeBases(): Promise<Page<KnowledgeBase>> {
  const res = await fetch(`${API_URL}/knowledge-bases`, {
    headers: headers(),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`加载失败 (${res.status}): ${await res.text()}`);
  }
  return (await res.json()) as Page<KnowledgeBase>;
}

/** 创建知识库。被 Server Action 调用。 */
export async function createKnowledgeBase(name: string, description: string): Promise<void> {
  const res = await fetch(`${API_URL}/knowledge-bases`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ name, description }),
  });
  if (!res.ok) {
    throw new Error(`创建失败 (${res.status}): ${await res.text()}`);
  }
}
