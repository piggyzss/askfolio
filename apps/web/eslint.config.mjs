/**
 * ESLint: 抓 TypeScript 抓不到的问题 - hooks 依赖漏写, 条件里调用 hook, <img> / <a> 的 Next 用法, 可访问性等.
 * 规则集就是 Next 官方的 next/core-web-vitals + next/typescript, 不自己加规则.
 *
 * eslint-config-next 15 还是旧格式 (.eslintrc), 用 FlatCompat 转成 ESLint 9 的扁平配置.
 * 运行: pnpm lint
 */

import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  // 生成的文件不检查: 改了也会被下一次 pnpm gen:api 覆盖
  { ignores: [".next/**", "node_modules/**", "src/lib/api/api-types.ts", "src/lib/api/error-codes.ts", "next-env.d.ts"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),

  // 目录的依赖方向: app → features → components → lib, 只能往下依赖 (见 docs/codemap.md)
  restrictImports("src/lib/**", ["@/app/*", "@/features/*", "@/components/*"], "lib 只放无 JSX 的通用逻辑，不能依赖上层"),
  restrictImports("src/components/**", ["@/app/*", "@/features/*"], "components 是共享组件，不能依赖具体功能"),
  // 同一个 feature 内部用 ./ 相对路径导入; 跨 feature 的共用代码应该下沉到 components 或 lib
  restrictImports("src/features/**", ["@/app/*", "@/features/*"], "feature 之间不互相导入"),
  // types 是最底层: 只有类型声明, 被所有层导入, 自己不依赖任何层
  restrictImports("src/types/**", ["@/*"], "types 只放独立的类型声明，不导入项目里的其他代码"),
];

function restrictImports(files, group, message) {
  return { files: [files], rules: { "no-restricted-imports": ["error", { patterns: [{ group, message }] }] } };
}

export default config;
