/**
 * ESLint (手机 App): 抓 TypeScript 抓不到的问题 —— hooks 依赖漏写、条件里调用 hook, 以及 TypeScript 的推荐规则.
 * 和网页一样只用现成的规则集, 不自己加规则; 样式必须用 token 由 src/ui/tokens.test.ts 守着.
 * 运行: pnpm lint
 */

import tsPlugin from "@typescript-eslint/eslint-plugin";
import tsParser from "@typescript-eslint/parser";
import reactHooks from "eslint-plugin-react-hooks";

export default [
  { ignores: ["node_modules/**", ".expo/**", "dist/**", "ios/**", "android/**", "expo-env.d.ts"] },
  {
    files: ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"],
    languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { "@typescript-eslint": tsPlugin, "react-hooks": reactHooks },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      // 名字以 _ 开头 = 故意不用的参数 / 变量 (代码里一直这么写)
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
];
