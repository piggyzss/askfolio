// 单元测试 (vitest): 只测不碰 React Native 的纯逻辑 (*.test.ts, 放在被测文件旁边).
import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["src/**/*.test.ts"] } });
