/**
 * 手机号验证码登录 (开发环境的假短信: 不真的发, 验证码固定 000000).
 * GitHub / Google 登录点不了第三方授权页, 不在这里测; 其他测试的登录状态见 auth.setup.ts.
 */

import { expect, test } from "@playwright/test";
import { E2E_PHONE, resetPhoneUser } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });
test.beforeEach(() => resetPhoneUser(E2E_PHONE.number));
test.afterAll(() => resetPhoneUser(E2E_PHONE.number));

test("sign in with a phone number and a code", async ({ page }) => {
  await page.goto("/login");
  // 号码可以带空格: 前后端都会规整成 11 位
  await page.getByPlaceholder("Mobile number").fill("139 0000 0000");
  await page.getByRole("button", { name: "Get code" }).click();
  await expect(page.getByText("Code sent. It's valid for 5 minutes.")).toBeVisible();
  // 发过之后要等一会儿才能重发
  await expect(page.getByRole("button", { name: /Resend in \d+s/ })).toBeDisabled();

  // 验证码不对: 留在登录页, 说清楚原因
  await page.getByPlaceholder("6-digit code").fill("123456");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("That code is wrong or has expired");
  await expect(page).toHaveURL(/\/login/);

  // 对了: 第一次登录自动建账号, 回到首页; 没有名字, 顶栏显示尾号
  await page.getByPlaceholder("6-digit code").fill(E2E_PHONE.code);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("banner").getByText("User 0000")).toBeVisible();
});

test("a number that isn't a mainland mobile is caught before sending", async ({ page }) => {
  await page.goto("/login");
  await page.getByPlaceholder("Mobile number").fill("12345");
  await page.getByRole("button", { name: "Get code" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Enter an 11-digit mainland China mobile number.");
});

test("the sign-in page marks the method used last time on this browser", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText("Last used")).toHaveCount(0); // 第一次来: 不标
  await page.evaluate(() => localStorage.setItem("askfolio.lastSignIn", "github"));
  await page.reload();
  await expect(page.getByRole("button", { name: /Continue with GitHub/ })).toContainText("Last used");
  await expect(page.getByRole("button", { name: /Continue with Google/ })).not.toContainText("Last used");
});

test("signing in with a phone number is remembered as the last method", async ({ page }) => {
  await page.goto("/login");
  await page.getByPlaceholder("Mobile number").fill(E2E_PHONE.number);
  await page.getByRole("button", { name: "Get code" }).click();
  await page.getByPlaceholder("6-digit code").fill(E2E_PHONE.code);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/");
  expect(await page.evaluate(() => localStorage.getItem("askfolio.lastSignIn"))).toBe("phone");
});
