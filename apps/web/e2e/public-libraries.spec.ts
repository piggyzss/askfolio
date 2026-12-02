/**
 * 公共知识库 (docs/ideas/rag/web-docs-source.md「公共知识库」): 目录 → 添加 → 首页「公共知识库」一组 → 库的页面 (来源卡片、
 * 能提问) → 移除. 公共库只能由平台的命令建 (services/api/scripts/public_library.py), 数据库里一个都没有时跳过.
 * 本地演示数据: 见 docs/ideas/rag/web-docs-source.md「做了什么」.
 */

import { expect, test } from "@playwright/test";
import { API_URL, headers, resetUser } from "./helpers";

type Item = { id: string; name: string; added: boolean };

test.beforeEach(async ({ request }) => {
  await resetUser(request);
  // 上一次测试添加过的公共库: 连记录一起移除 (resetUser 只管自己的知识库)
  const list = (await (await request.get(`${API_URL}/public-libraries`, { headers: headers() })).json()).data;
  for (const item of list.items as Item[]) {
    if (item.added) await request.delete(`${API_URL}/public-libraries/${item.id}/membership?erase_records=true`, { headers: headers() });
  }
});

test("add a public library from the catalog, use it, then remove it", async ({ page, request }) => {
  const list = (await (await request.get(`${API_URL}/public-libraries`, { headers: headers() })).json()).data;
  test.skip(list.items.length === 0, "no public library in this database");
  const first = list.items[0] as Item;

  // 首页: 一个都没添加时只有「浏览」卡
  await page.goto("/");
  await page.getByRole("link", { name: /Browse public libraries/ }).click();
  await expect(page).toHaveURL(/\/public-libraries$/);
  await expect(page.getByRole("heading", { level: 1, name: "Public libraries" })).toBeVisible();
  await expect(page.getByText(`0 of ${list.limit} added`)).toBeVisible();

  const row = page.getByRole("listitem").filter({ hasText: first.name });
  await row.getByRole("button", { name: "Add" }).click();
  await expect(row.getByText("Added")).toBeVisible();

  // 首页「公共知识库」一组里有它
  await page.goto("/");
  await page.getByRole("link", { name: first.name }).click();
  // 开发服务器第一次打开知识库页要现编译, 多等一会
  await expect(page).toHaveURL(new RegExp(`/kb/${first.id}$`), { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1, name: first.name })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Maintained by Askfolio")).toBeVisible();
  // 添加了: 能提问 (有文档的知识库默认打开 Ask 标签, 里面是提问框)
  await expect(page.getByPlaceholder("Ask anything about this library")).toBeVisible();

  // 移除: 确认框说记录保留
  await page.getByRole("button", { name: "Remove from my libraries" }).click();
  const dialog = page.getByRole("dialog", { name: "Remove this library?" });
  await expect(dialog).toContainText("come back if you add it again");
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name: "Add" })).toBeVisible();
  await expect(page.getByText("Add this library to ask questions")).toBeVisible();
});
