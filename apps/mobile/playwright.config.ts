/**
 * 手机端的端到端测试: 在网页预览 (expo start --web) 上用 Playwright 跑主流程.
 * 覆盖 JS 这一层 (页面、接口、状态); 相机、分享进来、Apple 登录这些原生部分还是按真机清单测 (docs/release/checklist.md).
 * 以后本机配好 iOS 模拟器, 再加 Maestro 测原生部分 (docs/ideas/engineering/code-health.md 第 5 条).
 *
 * 要先开着: 后端 (默认 :8000) 和手机端网页预览 (默认 :8084, `pnpm web`); 后端要允许预览的来源跨域:
 *   ASKFOLIO_CORS_ORIGINS='["http://localhost:3001","http://localhost:8084"]'
 * 换端口: MOBILE_WEB_URL / ASKFOLIO_API_URL. 跑: pnpm test:e2e
 * 用的测试用户和网页 e2e 是同一个 (github:e2e-user, 每个测试开头清空它的数据), 两边不要同时跑.
 */

import { defineConfig, devices } from "@playwright/test";

const WEB_URL = process.env.MOBILE_WEB_URL ?? "http://localhost:8084";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  timeout: 60_000, // 网页预览第一次打开每个页面要现编译, 比 Next.js 慢
  use: {
    ...devices["iPhone 13"],
    defaultBrowserType: "chromium",
    channel: "chrome",
    baseURL: WEB_URL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
