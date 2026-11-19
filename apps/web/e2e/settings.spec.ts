/**
 * 设置页: 自绘的下拉选择 (鼠标、键盘), 选了服务商之后模型建议跟着变, 点建议填入模型.
 * 不测 "保存 key": 那一步会真的请求模型服务商, 结果取决于网络和 key, 放在后端的单元测试里用假网关测.
 */

import { expect, test } from "@playwright/test";
import { resetUser } from "./helpers";

test.beforeEach(async ({ request, page }) => {
  await resetUser(request);
  await page.goto("/settings?tab=model");
});

test("choose a provider with the mouse", async ({ page }) => {
  const provider = page.getByLabel("Provider");
  await provider.click();
  await page.getByRole("listbox", { name: "Provider" }).getByRole("option", { name: "DeepSeek" }).click();

  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(provider).toHaveText("DeepSeek");
  await expect(page.getByLabel("Model")).toHaveValue("deepseek-chat");
  // "Get an API key" 链接跟着服务商换地址
  await expect(page.getByRole("link", { name: "Get an API key" })).toHaveAttribute("href", /deepseek\.com/);
});

test("pick a suggested model, and the key field is not a password field", async ({ page }) => {
  await page.getByRole("button", { name: "claude-opus-5-5" }).click();
  await expect(page.getByLabel("Model")).toHaveValue("claude-opus-5-5");
  await expect(page.getByRole("button", { name: "claude-opus-5-5" })).toHaveAttribute("aria-pressed", "true");

  // 不是 type="password": 否则浏览器把这里当登录表单, 弹出保存的账号, 还会把 API key 存进密码管理器
  await expect(page.getByLabel("API key")).not.toHaveAttribute("type", "password");
});

test("choose a provider with the keyboard", async ({ page }) => {
  const provider = page.getByLabel("Provider");
  await provider.focus();
  await page.keyboard.press("ArrowDown");
  const list = page.getByRole("listbox", { name: "Provider" });
  await expect(list).toBeFocused();

  // 按字母跳到以它开头的选项, Enter 选中, 焦点回到按钮
  await page.keyboard.press("g");
  await page.keyboard.press("Enter");
  await expect(provider).toHaveText("Google Gemini");
  await expect(provider).toBeFocused();

  // Esc 关闭但不改选择
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(provider).toHaveText("Google Gemini");
});
