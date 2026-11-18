/**
 * 桌面端的 e2e: 用 Playwright 启动真的 Electron App, 加载本地的网页 (:3001).
 * 网页和后端没开就由 webServer 帮你启动 (和 apps/web 的 e2e 同一套; 已经开着就直接用).
 * 登录交接那条要用网页 e2e 签好的会话 (apps/web/e2e/.auth/user.json): 先在 apps/web 跑过一次 e2e 才有.
 */
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  reporter: "line",
  webServer: [
    { command: "pnpm dev", cwd: "../web", url: "http://localhost:3001", reuseExistingServer: true, timeout: 120_000 },
    {
      command: "uv run uvicorn app.main:app --port 8000",
      cwd: "../../services/api",
      url: "http://localhost:8000/health",
      reuseExistingServer: true,
    },
  ],
});
