// 单元测试 (vitest): 只测不依赖浏览器和 React 的纯函数 (*.test.ts, 和被测文件放在一起).
// 页面级的端到端测试另外用 Playwright (pnpm test:e2e).
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts"] },
});
