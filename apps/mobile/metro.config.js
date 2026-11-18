// Metro (React Native 的打包工具) 配置. Expo 的默认配置已经认得 pnpm 工作区:
// 会监视仓库根目录, 能找到 packages/core / packages/tokens 的 TypeScript 源码并编译.
const { getDefaultConfig } = require("expo/metro-config");

module.exports = getDefaultConfig(__dirname);
