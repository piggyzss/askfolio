/**
 * 设置页「个人资料」: 改昵称, 上传照片再移除. 改完页面顶部 (读的是登录会话) 跟着换.
 * 每个测试开始前 resetUser 会把昵称和头像改回去.
 */

import { expect, test } from "@playwright/test";
import { resetUser } from "./helpers";

// 一张 2×1 的 PNG: 足够让浏览器解码、裁成正方形、缩成头像
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGOosXr7/0RF1H8AFkMFPC31A8YAAAAASUVORK5CYII=",
  "base64",
);

test.beforeEach(async ({ request, page }) => {
  await resetUser(request);
  await page.goto("/settings");
});

test("change the nickname, and the header shows it", async ({ page }) => {
  const header = page.getByRole("banner");
  await page.getByLabel("Nickname").fill("Folio Fan");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved")).toBeVisible();
  await expect(header.getByText("Folio Fan")).toBeVisible();
  // 再打开时输入框里填着现在的名字
  await page.reload();
  await expect(page.getByLabel("Nickname")).toHaveValue("Folio Fan");

  // 清空 = 恢复登录方式带来的名字 (测试用户是直接写 cookie 登录的, 后端没存 GitHub 的名字, 所以只看昵称不见了)
  await page.getByLabel("Nickname").fill("");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(header.getByText("Folio Fan")).toHaveCount(0);
});

test("upload a photo, then remove it and get the default avatar back", async ({ page }) => {
  const header = page.getByRole("banner");
  // 没有照片: 页面顶部和设置页都是默认头像 (浅紫圆底上的小文档)
  await expect(header.getByTestId("default-avatar")).toBeVisible();
  await page.getByTestId("avatar-file").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText("Saved")).toBeVisible();
  // 页面顶部换成上传的图片 (经 /api/me/avatar 转发), 并且能加载出来
  const img = header.locator('img[src^="/api/me/avatar?v="]');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(256);

  await expect(header.getByTestId("default-avatar")).toHaveCount(0);

  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.getByRole("button", { name: "Remove photo" })).toHaveCount(0);
  await expect(header.locator('img[src^="/api/me/avatar"]')).toHaveCount(0);
  await expect(header.getByTestId("default-avatar")).toBeVisible();
});
