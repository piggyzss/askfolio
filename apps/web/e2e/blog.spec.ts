/**
 * 博客 (/blog): 没登录也能看; 列表 → 文章 → 回到列表; 页脚有入口; sitemap 里有文章.
 */

import { expect, test } from "@playwright/test";

test.describe("blog (signed out)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("lists articles and opens one", async ({ page }) => {
    await page.goto("/blog");
    await expect(page.getByRole("heading", { level: 1, name: "Blog" })).toBeVisible();
    await page.getByRole("link", { name: /Active Recall vs\. Rereading/ }).click();
    await expect(page).toHaveURL(/\/blog\/active-recall-vs-rereading$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Active Recall vs. Rereading");
    await expect(page.getByRole("heading", { level: 2, name: "What the research actually found" })).toBeVisible();
    // 结尾的下载入口: 还没设 App Store 链接时是「即将上架」, 网页版入口去登录页
    await expect(page.getByText("Coming soon to the App Store")).toBeVisible();
    await expect(page.getByRole("link", { name: "Use on the web" })).toHaveAttribute("href", "/login");
    // 搜索引擎用的 canonical 指向正式域名
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://askfolio.net/blog/active-recall-vs-rereading",
    );
    await page.getByRole("link", { name: "All articles" }).click();
    await expect(page).toHaveURL(/\/blog$/);
  });

  test("footer links to the blog, sitemap lists articles", async ({ page, request }) => {
    await page.goto("/privacy");
    await page.getByRole("contentinfo").getByRole("link", { name: "Blog" }).click();
    await expect(page).toHaveURL(/\/blog$/);
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("https://askfolio.net/blog/active-recall-vs-rereading");
  });

  test("unknown article is a 404", async ({ page }) => {
    const res = await page.goto("/blog/no-such-article");
    expect(res?.status()).toBe(404);
  });
});
