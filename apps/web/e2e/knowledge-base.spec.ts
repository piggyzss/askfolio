/**
 * 知识库的一生: 新建 → 编辑 → 删除. 顺带覆盖弹窗的打开 / 关闭和确认弹窗的默认焦点.
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

test("create a knowledge base from the home page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New knowledge base" }).click();

  const dialog = page.getByRole("dialog", { name: "New knowledge base" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Name").fill("E2E notes");
  await dialog.getByRole("button", { name: "Create" }).click();

  // 建好直接跳到新知识库的页面
  await expect(page).toHaveURL(/\/kb\/\w+$/);
  await expect(page.getByRole("heading", { name: "E2E notes", level: 1 })).toBeVisible();
});

test("rename a knowledge base", async ({ page, request }) => {
  const id = await createKnowledgeBase(request, "Old name");
  await page.goto(`/kb/${id}`);

  await page.getByRole("button", { name: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Knowledge base settings" });
  await dialog.getByLabel("Name").fill("New name");
  await dialog.getByRole("button", { name: "Save changes" }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "New name", level: 1 })).toBeVisible();
});

test("delete a knowledge base after confirming", async ({ page, request }) => {
  const id = await createKnowledgeBase(request, "To be deleted");
  await page.goto(`/kb/${id}`);

  await page.getByRole("button", { name: "Delete knowledge base" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete knowledge base" });
  // 危险操作默认停在 "取消" 上: 误按回车不会删东西
  await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();

  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("To be deleted")).toHaveCount(0);
});
