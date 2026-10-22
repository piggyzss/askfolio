"use server";

/**
 * Server Actions。
 *
 * "use server" 标记的函数运行在服务端，但可以被客户端组件当普通函数调用 ——
 * Next.js 在背后帮你生成了一个 POST 端点。
 *
 * Server Actions 和 Route Handlers 的区别：
 *   Route Handler 是你自己定义的 HTTP 端点，适合给外部调用、需要自定义协议的场景。
 *   Server Action 是「表单提交 / 变更数据」的专用通道，和 revalidate 天然集成。
 *   关键共同点：**两者都必须自己做鉴权和校验**。Server Action 看起来像本地函数调用，
 *   但它实际是一个公开的 HTTP 端点，任何人都能构造请求直接打它。
 */

import { revalidatePath } from "next/cache";
import { createKnowledgeBase } from "@/lib/api";

export async function createKnowledgeBaseAction(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  await createKnowledgeBase(name, "");

  // 告诉 Next.js：首页的数据变了，下次访问要重新取。
  // 没有这一行，新建完列表不会更新 —— 这是 D9 讲缓存时的伏笔。
  revalidatePath("/");
}
