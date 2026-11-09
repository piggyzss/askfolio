/**
 * e2e 测试的共用部分: 测试用户, 以及直接调 FastAPI 准备 / 清理数据的函数.
 *
 * 准备数据走后端接口而不是点页面: 快, 而且每个测试只在页面上测它真正关心的那一步.
 * 测试用户有自己独立的 id, 本地开发时它的数据和你自己账号的数据互不影响.
 */

import type { APIRequestContext } from "@playwright/test";

export const E2E_USER = { id: "github:e2e-user", name: "E2E Tester", email: "e2e@example.com" };

const API_URL = process.env.ASKFOLIO_API_URL ?? "http://localhost:8000";

function headers(): Record<string, string> {
  const internalKey = process.env.ASKFOLIO_INTERNAL_API_KEY;
  return { "X-User-Id": E2E_USER.id, ...(internalKey ? { "X-Internal-Key": internalKey } : {}) };
}

/** 删掉测试用户的全部知识库, 让每个测试都从 "还没有知识库" 开始. */
export async function resetUser(request: APIRequestContext): Promise<void> {
  const res = await request.get(`${API_URL}/knowledge-bases`, { headers: headers() });
  // 成功响应都包在 {code, message, data} 外壳里
  const { items } = ((await res.json()) as { data: { items: { id: string }[] } }).data;
  for (const kb of items) {
    await request.delete(`${API_URL}/knowledge-bases/${kb.id}`, { headers: headers() });
  }
  await request.delete(`${API_URL}/me/llm-settings/credential`, { headers: headers() });
}

export async function createKnowledgeBase(request: APIRequestContext, name: string): Promise<string> {
  const res = await request.post(`${API_URL}/knowledge-bases`, { headers: headers(), data: { name } });
  return ((await res.json()) as { data: { id: string } }).data.id;
}

export async function uploadDocument(
  request: APIRequestContext,
  kbId: string,
  name: string,
  text: string,
): Promise<string> {
  const res = await request.post(`${API_URL}/knowledge-bases/${kbId}/documents`, {
    headers: headers(),
    multipart: { file: { name, mimeType: "text/markdown", buffer: Buffer.from(text) } },
  });
  return ((await res.json()) as { data: { id: string } }).data.id;
}
