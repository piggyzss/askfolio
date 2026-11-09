/**
 * 首页: 未登录看到的介绍, 主题切换, 登录后的顶栏.
 */

import { expect, test } from "@playwright/test";
import { resetUser } from "./helpers";

test.describe("signed out", () => {
  // 这一组不带登录 cookie
  test.use({ storageState: { cookies: [], origins: [] } });

  test("shows the intro and a sign-in link", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Turn your documents");
    await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    // 设置是按用户存的: 没登录不显示入口
    await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);
  });

  test("theme toggle switches to dark and remembers it", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).not.toHaveClass(/dark/);

    await page.getByRole("button", { name: "Toggle dark mode" }).click();
    await expect(html).toHaveClass(/dark/);

    await page.reload();
    await expect(html).toHaveClass(/dark/);
  });
});

test.describe("signed in", () => {
  test.beforeEach(async ({ request }) => resetUser(request));

  test("shows starter ideas when there are no knowledge bases", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("You don't have any yet.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Product handbook/ })).toBeVisible();
  });

  test("header stays on screen while scrolling and links to settings", async ({ page }) => {
    await page.goto("/");
    await page.mouse.wheel(0, 1500);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
    // sticky: 滚动之后顶栏仍然贴在视口顶部
    const header = page.getByRole("banner");
    await expect.poll(async () => (await header.boundingBox())?.y).toBe(0);

    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  });
});
