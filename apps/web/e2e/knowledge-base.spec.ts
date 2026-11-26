/**
 * 知识库的一生: 新建 → 编辑 → 删除. 顺带覆盖弹窗的打开 / 关闭和确认弹窗的默认焦点.
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

test("create a library from the home page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New library" }).click();

  const dialog = page.getByRole("dialog", { name: "New library" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Name").fill("E2E notes");
  await dialog.getByRole("button", { name: "Create" }).click();

  // 建好直接跳到新知识库的页面
  await expect(page).toHaveURL(/\/kb\/\w+$/);
  await expect(page.getByRole("heading", { name: "E2E notes", level: 1 })).toBeVisible();
});

test("rename a library", async ({ page, request }) => {
  const id = await createKnowledgeBase(request, "Old name");
  await page.goto(`/kb/${id}`);

  // 设置和删除收在标题旁的「···」菜单里
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Library settings" });
  await dialog.getByLabel("Name").fill("New name");
  await dialog.getByRole("button", { name: "Save changes" }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "New name", level: 1 })).toBeVisible();
});

test("delete a library after confirming", async ({ page, request }) => {
  const id = await createKnowledgeBase(request, "To be deleted");
  await page.goto(`/kb/${id}`);

  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete library" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete library" });
  // 危险操作默认停在 "取消" 上: 误按回车不会删东西
  await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();

  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("To be deleted")).toHaveCount(0);
});
