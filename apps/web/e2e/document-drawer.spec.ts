/**
 * 文档抽屉: 在知识库页上点文件名打开, 不跳页; 打开状态记在地址里 (?doc=), 关闭, 旧地址跳转; 窄屏上的文档入口.
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, resetUser, uploadDocument } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

test("view a document in a drawer without leaving the page", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Drawer notes");
  const docId = await uploadDocument(request, kbId, "notes.md", "# Hello\n\nDrawer body text.");
  await page.goto(`/kb/${kbId}`);

  // 宽屏: 文档在左栏的紧凑列表里, 点文件名打开抽屉
  await page.getByRole("link", { name: "notes.md" }).click();
  const drawer = page.getByRole("dialog", { name: "notes.md" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText("Drawer body text.")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/kb/${kbId}\\?doc=${docId}$`));
  // 知识库页还在抽屉后面
  await expect(page.getByRole("heading", { name: "Drawer notes", level: 1 })).toBeAttached();

  // 切分结果是内部实现, 不给用户看
  await expect(drawer.getByRole("link", { name: "Chunks" })).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/kb/${kbId}$`));
});

test("the old document address opens the drawer", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Old links");
  const docId = await uploadDocument(request, kbId, "old.md", "Still works.");
  await page.goto(`/kb/${kbId}/documents/${docId}`);

  await expect(page).toHaveURL(new RegExp(`/kb/${kbId}\\?doc=${docId}$`));
  await expect(page.getByRole("dialog", { name: "old.md" }).getByText("Still works.")).toBeVisible();
});

test("on a narrow screen, documents open from the button next to Ask", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Phone notes");
  await uploadDocument(request, kbId, "phone.md", "On the go.");
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`/kb/${kbId}`);

  await page.getByRole("button", { name: "1 document", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Documents" });
  await expect(sheet.getByRole("link", { name: "phone.md" })).toBeVisible();
});
