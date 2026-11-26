/**
 * App 连哪个后端, 哪个网页.
 *
 * 开发时: 手机通过局域网连你电脑上的开发服务器. Expo 把电脑的局域网地址告诉 App
 * (Constants.expoConfig.hostUri, 比如 "192.168.1.5:8081", 8081 是 Expo 的打包服务),
 * 后端 (:8000) 和网页 (:3001) 在同一台电脑上, 换个端口就是. 手机上不能写 localhost: 那是手机自己.
 * 打包上线时: 用 EXPO_PUBLIC_API_URL / EXPO_PUBLIC_WEB_URL (构建时写进 App).
 */

import Constants from "expo-constants";

function devHost(): string {
  const hostUri = Constants.expoConfig?.hostUri; // "192.168.1.5:8081"
  return hostUri ? hostUri.split(":")[0] : "localhost";
}

// 正式包 (不是开发版) 必须带上线上地址: 没带就退回 localhost, App 装上后什么都连不上, 却不报错.
// 宁可一打开就报错, 在 TestFlight 里第一眼就发现 (地址在 EAS 的环境变量里配, 见 docs/ideas/platform/release.md)
if (!__DEV__ && (!process.env.EXPO_PUBLIC_API_URL || !process.env.EXPO_PUBLIC_WEB_URL)) {
  throw new Error("EXPO_PUBLIC_API_URL and EXPO_PUBLIC_WEB_URL must be set for a release build");
}

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? `http://${devHost()}:8000`;
export const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? `http://${devHost()}:3001`;
