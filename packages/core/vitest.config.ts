// 单元测试 (vitest): 共享包里全是纯函数, 测试和被测文件放在一起 (*.test.ts)
import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["src/**/*.test.ts"] } });
