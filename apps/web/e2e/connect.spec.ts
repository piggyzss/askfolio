/**
 * 设置页「连接」: 点 Claude Code 卡片的「Copy command」(后台生成以工具命名的令牌) → 拿到命令 → 用这个令牌真的调一次 /mcp
 * (列表里看得到最近一次使用和最近 7 天的调用次数) → 撤销后调不通.
 * (/mcp 的工具本身在后端 tests/test_mcp.py 里测)
 */

import { expect, test } from "@playwright/test";
import { API_URL, E2E_USER, resetUser } from "./helpers";

async function callTool(request: import("@playwright/test").APIRequestContext, token: string, name: string) {
  return request.post(`${API_URL}/mcp`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: {} } },
  });
}

async function listTools(request: import("@playwright/test").APIRequestContext, token: string) {
  return request.post(`${API_URL}/mcp`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
  });
}

test.beforeEach(async ({ request }) => {
  await resetUser(request);
  // 上一次跑到一半留下的令牌也撤销掉, 列表从空开始
  const headers = {
    "X-User-Id": E2E_USER.id,
    ...(process.env.ASKFOLIO_INTERNAL_API_KEY ? { "X-Internal-Key": process.env.ASKFOLIO_INTERNAL_API_KEY } : {}),
  };
  const res = await request.get(`${API_URL}/me/access-tokens`, { headers });
  for (const tok of ((await res.json()) as { data: { id: string }[] }).data) {
    await request.delete(`${API_URL}/me/access-tokens/${tok.id}`, { headers });
  }
});

test("connect Claude Code with one button, use the token over MCP, then disconnect", async ({ page, request, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/settings?tab=connect");
  // 三张卡片: Claude Code / Cursor / VS Code, 还没连过时没有「已连接的工具」
  await expect(page.getByRole("button", { name: "Add to Cursor" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to VS Code" })).toBeVisible();
  await expect(page.getByText(/^Connected tools/)).toHaveCount(0);

  await page.getByRole("button", { name: "Copy command" }).click();
  await expect(page.getByText(/^Copied\. Paste it into your terminal/)).toBeVisible();
  const command = await page.locator("pre").filter({ hasText: "claude mcp add" }).textContent();
  const token = command!.match(/Bearer (afp_\S+)"/)![1];
  expect(command).toContain(`${API_URL}/mcp`);

  const ok = await listTools(request, token);
  expect(ok.status()).toBe(200);
  expect(JSON.stringify(await ok.json())).toContain("list_knowledge_bases");

  // 复制到剪贴板的就是面板里这一行
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(command);

  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Connected tools (1)")).toBeVisible();
  await expect(page.getByText("Claude Code", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("No calls in the last 7 days")).toBeVisible(); // 「有哪些工具」不算调用
  expect((await callTool(request, token, "list_knowledge_bases")).status()).toBe(200);
  await page.reload(); // 「最近一次使用」和用量是刚才那几次请求写进去的
  await expect(page.getByText(/last used/)).toBeVisible();
  await expect(page.getByText("Last 7 days: 1 call · list_knowledge_bases 1")).toBeVisible();
  await page.getByRole("button", { name: "Revoke" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText(/^Connected tools/)).toHaveCount(0);
  expect((await listTools(request, token)).status()).toBe(401);
});
