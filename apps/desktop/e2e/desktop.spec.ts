/**
 * 桌面端 (Electron) 的 e2e: 窗口加载网页、网页里有桌面桥、站外链接交给系统浏览器、
 * 以及 GitHub / Google 登录的整条交接 (系统浏览器那一段用一个已登录的浏览器代替: 授权页点不了).
 */

import { join } from "node:path";
import { _electron as electron, chromium, type ElectronApplication, expect, test } from "@playwright/test";

const WEB = "http://localhost:3001";
const SIGNED_IN = join(__dirname, "../../web/e2e/.auth/user.json");

let app: ElectronApplication;

test.beforeEach(async () => {
  // --lang: 界面用英文 (不然跟着系统语言, 测试里的文案对不上)
  app = await electron.launch({
    args: [join(__dirname, "../dist/main.js"), "--lang=en-US"],
    env: { ...process.env, ASKFOLIO_URL: WEB },
  });
  // 每条测试从没登录开始: 上一次登录的会话 cookie 存在 App 的用户数据里
  // 系统浏览器换成记录: 测试里不真的打开浏览器, 只看 App 想打开什么
  await app.evaluate(async ({ session, shell }) => {
    await session.defaultSession.clearStorageData();
    (globalThis as { opened?: string[] }).opened = [];
    shell.openExternal = async (url: string) => {
      (globalThis as { opened?: string[] }).opened!.push(url);
    };
  });
});

test.afterEach(async () => app.close());

const opened = () => app.evaluate(() => (globalThis as { opened?: string[] }).opened ?? []);

test("the window loads the web app and exposes the desktop bridge", async () => {
  const page = await app.firstWindow();
  await page.reload();
  // 桌面 App 没有介绍页: 没登录直接到登录页
  await expect(page).toHaveURL(`${WEB}/login`);
  await expect(page.getByText("askfolio.").first()).toBeVisible();
  // 桌面桥只有 signIn 一个函数; 网页碰不到 Node (没有 require / process)
  expect(await page.evaluate(() => Object.keys((window as { askfolioDesktop?: object }).askfolioDesktop ?? {}))).toEqual(["signIn"]);
  expect(await page.evaluate(() => typeof (window as { require?: unknown }).require)).toBe("undefined");
});

test("links to other sites open in the system browser, not in the window", async () => {
  const page = await app.firstWindow();
  await expect(page.getByText("askfolio.").first()).toBeVisible();
  // 页面里放一个站外链接点一下 (同一个标签页里跳转)
  await page.evaluate(() => {
    const link = Object.assign(document.createElement("a"), { href: "https://example.com/somewhere", textContent: "outside" });
    document.body.append(link);
  });
  await page.getByText("outside").click();
  await expect.poll(opened).toEqual(["https://example.com/somewhere"]);
  // 窗口还停在原来的页面
  expect(await page.evaluate(() => location.href)).toBe(`${WEB}/login`);
});

test("GitHub sign-in happens in the system browser and comes back to the window", async () => {
  const page = await app.firstWindow();
  await page.goto(`${WEB}/login`);
  await page.getByRole("button", { name: "Continue with GitHub" }).click();
  await expect(page.getByText("Finish signing in in your browser.")).toBeVisible();

  // App 打开了系统浏览器, 去 /desktop/sign-in, 带着本机端口、state 和 PKCE 的 code_challenge
  await expect.poll(async () => (await opened()).length).toBe(1);
  const start = new URL((await opened())[0]);
  expect(start.pathname).toBe("/desktop/sign-in");
  expect(start.searchParams.get("provider")).toBe("github");

  // "系统浏览器": 一个已经登录的浏览器, 直接走到 handoff (GitHub 授权页这一段跳过), 跟着跳回本机端口
  const browser = await chromium.launch({ channel: "chrome" });
  const context = await browser.newContext({ storageState: SIGNED_IN });
  const tab = await context.newPage();
  const port = start.searchParams.get("port")!;
  const state = start.searchParams.get("state")!;
  const challenge = start.searchParams.get("code_challenge")!;
  expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  await tab.goto(`${WEB}/desktop/handoff?${new URLSearchParams({ port, state, code_challenge: challenge })}`);
  await expect(tab.getByText("Signed in. You can go back to Askfolio.")).toBeVisible();
  await browser.close();

  // 桌面窗口自己登录了: 桌面布局, 左边是知识库列表 (没登录看不到).
  // 不查名字: 用户资料来自后端, 而 e2e 用户的名字只写在测试签的会话里, 后端里没有
  const sidebar = page.getByRole("navigation", { name: "Knowledge bases" });
  await expect(sidebar).toBeVisible();
  // ⌘K / Ctrl+K 把光标放进侧栏的搜索框 (刚登录完页面还在水合, 快捷键还没挂上: 重试到光标进去为止)
  const search = sidebar.getByRole("searchbox", { name: "Search knowledge bases" });
  await expect(async () => {
    await page.keyboard.press(process.platform === "darwin" ? "Meta+K" : "Control+K");
    await expect(search).toBeFocused({ timeout: 1000 });
  }).toPass();
  // 输入就筛选: 一个都对不上时说一声
  await search.fill("no such knowledge base");
  await expect(sidebar.getByText("No knowledge base matches.")).toBeVisible();
  // 侧栏底部的新建角: 打开新建弹窗
  await sidebar.getByRole("button", { name: "New knowledge base" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
