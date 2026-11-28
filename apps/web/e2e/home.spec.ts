/**
 * 首页: 未登录看到的介绍, 主题切换, 登录后的顶栏.
 */

import { expect, test } from "@playwright/test";
import { resetUser } from "./helpers";

test.describe("signed out", () => {
  // 这一组不带登录 cookie
  test.use({ storageState: { cookies: [], origins: [] } });

  test("shows the landing page and a sign-in link", async ({ page }) => {
    await page.goto("/");
    // 落地页 (features/home/components/landing/): 首屏 + How it works + 宣传片 + 卖点 + 价格 + 常见问题
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Turn your notes");
    await expect(page.getByLabel(/Askfolio on iPhone/)).toBeVisible(); // 首屏手机里的循环短片
    // 还没设 App Store 链接 (NEXT_PUBLIC_APP_STORE_URL): 下载按钮是「即将上架」, 不能点
    await expect(page.getByText("Coming soon to the App Store").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Use on the web" })).toHaveAttribute("href", "/login");
    await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pricing" })).toBeVisible();
    await expect(page.getByText("$0.99", { exact: true })).toBeVisible();
    // 常见问题: 收起时答案在 inert 的折叠区里 (高 0、透明), 点开才展开
    const answer = page.getByText(/You pay once on the App Store/);
    const question = page.getByRole("button", { name: "Is it a subscription?" });
    await expect(question).toHaveAttribute("aria-expanded", "false");
    await question.click();
    await expect(question).toHaveAttribute("aria-expanded", "true");
    await expect(answer).toBeVisible();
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

  test("shows starter ideas when there are no libraries", async ({ page }) => {
    await page.goto("/");
    // 登录后首页还是原来的主视觉 (新建知识库), 不显示落地页
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Too much to read?");
    await expect(page.getByRole("heading", { name: "Pricing" })).toHaveCount(0);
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
