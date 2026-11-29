/**
 * 端到端测试 (Playwright): 在真浏览器里点页面, 走完整条链路 (Next.js → FastAPI → MongoDB).
 *
 * 跑之前要有: MongoDB (docker compose up -d mongo). 前后端的开发服务器已经开着就直接用,
 * 没开就由下面的 webServer 帮你启动 (reuseExistingServer).
 *
 *   pnpm test:e2e            跑全部
 *   pnpm test:e2e --ui       可视化地一步步看
 *
 * 浏览器用本机装的 Chrome (channel: "chrome"), 不额外下载 Playwright 自带的浏览器.
 */

import { defineConfig } from "@playwright/test";

// 默认测 :3001 (作者开着的 next dev). 在另一个工作目录 (git worktree) 里测时, 用 E2E_WEB_URL 指向那边自己起的开发服务器
const WEB_URL = process.env.E2E_WEB_URL ?? "http://localhost:3001";
const API_URL = process.env.ASKFOLIO_API_URL ?? "http://localhost:8000";

export default defineConfig({
  testDir: "./e2e",
  // 测试之间共用一个本地数据库和同一个测试用户: 一个一个跑, 互不干扰
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: WEB_URL,
    channel: "chrome",
    // 失败时留下现场: 截图 + 操作录像 (trace), 用 `pnpm exec playwright show-trace` 打开
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    // 先签一个测试用户的登录会话, 存成 storageState; 其余测试都以这个用户的身份打开页面
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chrome",
      dependencies: ["setup"],
      use: { storageState: "e2e/.auth/user.json" },
    },
  ],
  webServer: [
    { command: "pnpm dev", url: WEB_URL, reuseExistingServer: true },
    {
      command: "uv run uvicorn app.main:app --port 8000",
      cwd: "../../services/api",
      url: `${API_URL}/health`,
      reuseExistingServer: true,
    },
  ],
});
