/**
 * e2e 测试的共用部分: 测试用户, 以及直接调 FastAPI 准备 / 清理数据的函数.
 *
 * 准备数据走后端接口而不是点页面: 快, 而且每个测试只在页面上测它真正关心的那一步.
 * 测试用户有自己独立的 id, 本地开发时它的数据和你自己账号的数据互不影响.
 */

import { execFileSync } from "node:child_process";
import path from "node:path";
import type { APIRequestContext } from "@playwright/test";

export const E2E_USER = { id: "github:e2e-user", name: "E2E Tester", email: "e2e@example.com" };

/** 手机号登录用的测试号码. 开发环境是假短信, 验证码固定 000000 (services/api/app/modules/auth/clients/sms.py 的 FakeSms) */
export const E2E_PHONE = { number: "13900000000", code: "000000" };

/**
 * 删掉测试号码登录建出来的用户, 以及发验证码的计数 (每个号码每天只能发 10 条, 不清掉的话多跑几次测试就会被限住).
 * 后端没有 "删除账号" 接口, 所以直接在开发库里删; 只碰这个测试号码和本机 IP 的计数.
 */
export function resetPhoneUser(phone: string): void {
  const script = [
    "import asyncio, sys",
    "from pymongo import AsyncMongoClient",
    "from app.core.config import get_settings",
    "from app.modules.auth.services.auth import _phone_key",
    "async def main(phone):",
    "    s = get_settings()",
    "    db = AsyncMongoClient(s.mongo_url)[s.db_name]",
    "    account = await db.accounts.find_one({'_id': 'phone:' + phone})",
    "    if account:",
    "        await db.users.delete_one({'_id': account['user_id']})",
    "        await db.accounts.delete_one({'_id': account['_id']})",
    "    key = _phone_key(phone)",
    "    await db.quota.delete_many({'_id': {'$regex': f'^sms:(phone:{key}|check:{key}|ip:)'}})",
    "asyncio.run(main(sys.argv[1]))",
  ].join("\n");
  const api = path.resolve(__dirname, "../../../services/api");
  execFileSync("uv", ["run", "python", "-c", script, phone], { cwd: api });
}

export const API_URL = process.env.ASKFOLIO_API_URL ?? "http://localhost:8000";

export function headers(): Record<string, string> {
  const internalKey = process.env.ASKFOLIO_INTERNAL_API_KEY;
  return { "X-User-Id": E2E_USER.id, ...(internalKey ? { "X-Internal-Key": internalKey } : {}) };
}

/** 在后端建出 e2e 用户 (Auth.js 只签了 cookie, 不会走 /auth/oauth). 设置页、扫码、桌面交接都要这份用户文档. */
export async function ensureE2eUser(request: APIRequestContext): Promise<void> {
  const res = await request.post(`${API_URL}/auth/oauth`, {
    data: { provider: "github", provider_account_id: "e2e-user", name: E2E_USER.name, image: null },
  });
  if (!res.ok()) throw new Error(`ensureE2eUser failed: ${res.status()} ${await res.text()}`);
}

/** 删掉测试用户的全部知识库, 让每个测试都从 "还没有知识库" 开始. */
export async function resetUser(request: APIRequestContext): Promise<void> {
  await ensureE2eUser(request);
  const res = await request.get(`${API_URL}/knowledge-bases`, { headers: headers() });
  // 成功响应都包在 {code, message, data} 外壳里
  const { items } = ((await res.json()) as { data: { items: { id: string }[] } }).data;
  for (const kb of items) {
    await request.delete(`${API_URL}/knowledge-bases/${kb.id}`, { headers: headers() });
  }
  await request.delete(`${API_URL}/me/llm-settings/credential`, { headers: headers() });
  // 个人资料改回登录方式带来的名字和头像 (页面顶部显示的名字, 别的测试会用到)
  await request.put(`${API_URL}/me/profile/nickname`, { headers: headers(), data: { nickname: null } });
  await request.delete(`${API_URL}/me/profile/avatar`, { headers: headers() });
  // 「先认识一下你」: 存一份空的 (= 跳过), 首页不再自动弹出对话框挡住页面
  await request.put(`${API_URL}/me/learner-profile`, { headers: headers(), data: {} });
  // 学习设置 (每个人一份, 所有知识库通用) 改回默认: 自动题型, 一轮 10 道
  await request.put(`${API_URL}/me/learn-settings`, { headers: headers(), data: { preference: "auto", round_length: 10, follow_up: true } });
  // 跳过「关于你」引导: 新库里测试用户还没答过, 弹窗会挡住页面上的点击
  await request.put(`${API_URL}/me/learner-profile`, { headers: headers(), data: {} });
}

export async function createKnowledgeBase(request: APIRequestContext, name: string): Promise<string> {
  const res = await request.post(`${API_URL}/knowledge-bases`, { headers: headers(), data: { name } });
  return ((await res.json()) as { data: { id: string } }).data.id;
}

/** content: 文字 (md / txt) 或者文件的字节 (pdf, 见 makePdf). 类型由后端按扩展名定, mimeType 随便填 */
export async function uploadDocument(
  request: APIRequestContext,
  kbId: string,
  name: string,
  content: string | Buffer,
): Promise<string> {
  const buffer = typeof content === "string" ? Buffer.from(content) : content;
  const res = await request.post(`${API_URL}/knowledge-bases/${kbId}/documents`, {
    headers: headers(),
    multipart: { file: { name, mimeType: "application/octet-stream", buffer } },
  });
  return ((await res.json()) as { data: { id: string } }).data.id;
}

/** 等这个知识库的文档都处理完 (后台 worker 切分, 嵌入; 本地一般一两秒). 超时就抛错, 测试失败时看得出卡在哪 */
export async function waitUntilReady(request: APIRequestContext, kbId: string, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await request.get(`${API_URL}/knowledge-bases/${kbId}/documents`, { headers: headers() });
    const { items } = ((await res.json()) as { data: { items: { status: string }[] } }).data;
    if (items.length > 0 && items.every((d) => d.status === "ready")) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`documents in ${kbId} were not ready after ${timeoutMs}ms`);
}

/**
 * 每页一行英文的最小 PDF (和后端测试 tests/test_parser.py 的 make_pdf 一样).
 * 对象的字节偏移 (xref) 要算准, 否则 PDF 阅读器会报损坏.
 */
export function makePdf(...pages: string[]): Buffer {
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + 2 * i} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  pages.forEach((text, i) => {
    const content = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`,
    );
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, n) => {
    offsets.push(out.length);
    out += `${n + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((off) => `${String(off).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

/**
 * 一份 Word 文档 (标题 + 段落 + 列表), 用后端的 python-docx 现场生成: 自己拼 docx (zip + XML) 太繁琐,
 * 后端的环境本来就在 (跑 e2e 要开着 FastAPI).
 */
export function makeDocx(): Buffer {
  const script = [
    "import base64, io, sys",
    "from docx import Document",
    "d = Document()",
    "d.add_heading('Deploy guide', level=1)",
    "d.add_paragraph('Push to railway to deploy.')",
    "d.add_paragraph('Set the api key', style='List Bullet')",
    "out = io.BytesIO(); d.save(out)",
    "sys.stdout.write(base64.b64encode(out.getvalue()).decode())",
  ].join("\n");
  const api = path.resolve(__dirname, "../../../services/api");
  return Buffer.from(execFileSync("uv", ["run", "python", "-c", script], { cwd: api }).toString(), "base64");
}
