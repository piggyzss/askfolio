/**
 * 文档站 (/docs): 没登录也能看; 目录 → 一页 → 下一页; 正文里的 {{MCP_URL}} 换成了真实地址;
 * 顶栏、页脚和设置页「连接」有入口; sitemap 里有文档页.
 * 开发环境后端的 features.mcp 是开着的, 所以「连接其他应用」那一组会出现 (线上关着时整组不显示, 见 features/docs/meta.test.ts)
 */

import { expect, test } from "@playwright/test";
import { API_URL } from "./helpers";

test.describe("docs (signed out)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("lists pages, opens one and walks to the next", async ({ page }) => {
    await page.goto("/docs");
    await expect(page.getByRole("heading", { level: 1, name: "Docs" })).toBeVisible();
    await expect(page.getByRole("link", { name: /What is Askfolio/ })).toBeVisible();

    await page.getByRole("link", { name: /Connect Claude Code, Cursor or VS Code/ }).click();
    await expect(page).toHaveURL(/\/docs\/mcp-setup$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Connect Claude Code, Cursor or VS Code");
    // 占位符换成了这个网站连的后端地址
    await expect(page.locator("pre").filter({ hasText: "claude mcp add" })).toContainText(`${API_URL}/mcp`);
    await expect(page.getByText("{{MCP_URL}}")).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://askfolio.net/docs/mcp-setup",
    );

    await page.getByRole("link", { name: /Next\s*Tool reference/ }).click();
    await expect(page).toHaveURL(/\/docs\/mcp-tools$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tool reference");
  });

  test("header and footer link to the docs, sitemap lists pages", async ({ page, request }) => {
    await page.goto("/privacy");
    await page.getByRole("banner").getByRole("link", { name: "Docs" }).click();
    await expect(page).toHaveURL(/\/docs$/);
    // 左边目录里是短名字, 组名就叫 MCP
    await page.goto("/docs/mcp-setup");
    const nav = page.getByRole("navigation", { name: "Documentation" }).first();
    await expect(nav.getByText("MCP", { exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Setup", exact: true })).toBeVisible();
    await page.goto("/privacy");
    await page.getByRole("contentinfo").getByRole("link", { name: "Docs" }).click();
    await expect(page).toHaveURL(/\/docs$/);
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("https://askfolio.net/docs/introduction");
  });

  test("landing MCP section links to the MCP docs", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Set up MCP" }).click();
    await expect(page).toHaveURL(/\/docs\/mcp$/);
  });

  test("unknown page is a 404", async ({ page }) => {
    const res = await page.goto("/docs/no-such-page");
    expect(res?.status()).toBe(404);
  });
});

test("settings Connect links to the setup guide", async ({ page }) => {
  await page.goto("/settings?tab=connect");
  await page.getByRole("link", { name: "Setup guide, tool list and example prompts" }).click();
  await expect(page).toHaveURL(/\/docs\/mcp$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Use your libraries in other AI apps");
});
