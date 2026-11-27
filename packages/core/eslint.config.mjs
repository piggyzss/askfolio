/**
 * ESLint (共享包): 主要守一条规矩 —— core 是网页、桌面、手机三端共用的纯逻辑, 不能依赖任何一端的框架.
 * 依赖都装在仓库根的 node_modules (pnpm 的 hoisted 模式), 所以在这里写 import "react" 也能编译通过,
 * 只能靠 lint 拦. 另外加上 TypeScript 的推荐规则 (没用到的变量等).
 * 运行: pnpm lint
 */

import tsPlugin from "@typescript-eslint/eslint-plugin";
import tsParser from "@typescript-eslint/parser";

export default [
  { ignores: ["node_modules/**", "src/api/api-types.ts", "src/api/error-codes.ts"] },
  {
    files: ["src/**/*.ts"],
    languageOptions: { parser: tsParser },
    plugins: { "@typescript-eslint": tsPlugin },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      // 名字以 _ 开头 = 故意不用的参数 / 变量 (代码里一直这么写)
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["react", "react-*", "react/*", "next", "next/*", "expo", "expo-*", "@expo/*", "react-native", "react-native-*", "electron"],
              message: "packages/core 是三端共用的纯逻辑, 不能依赖 React / Next / Expo / React Native / Electron. 和界面有关的放到各端自己的代码里",
            },
          ],
        },
      ],
    },
  },
];
