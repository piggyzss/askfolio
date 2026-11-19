/**
 * 刷新令牌存哪: 系统的安全存储 (iOS 钥匙串 / 安卓 Keystore 加密), 别的 App 读不到, 卸载即清.
 * 访问令牌只放内存 (client.ts): 它 15 分钟就过期, App 重开时用刷新令牌换一个新的就行.
 *
 * 网页预览 (expo start --web) 没有安全存储, 退回 localStorage: 只在开发时截图用, 不是正式的端.
 */

import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const KEY = "askfolio.refresh_token";

export async function loadRefreshToken(): Promise<string | null> {
  if (Platform.OS === "web") return globalThis.localStorage?.getItem(KEY) ?? null;
  return SecureStore.getItemAsync(KEY);
}

export async function saveRefreshToken(token: string | null): Promise<void> {
  if (Platform.OS === "web") {
    if (token) globalThis.localStorage?.setItem(KEY, token);
    else globalThis.localStorage?.removeItem(KEY);
    return;
  }
  if (token) await SecureStore.setItemAsync(KEY, token);
  else await SecureStore.deleteItemAsync(KEY);
}

// - 本机的小设置 (不是机密, 但安全存储用起来最省事; 网页预览同样退回 localStorage) -

export async function loadSetting(key: string): Promise<string | null> {
  const k = `askfolio.${key}`;
  if (Platform.OS === "web") return globalThis.localStorage?.getItem(k) ?? null;
  return SecureStore.getItemAsync(k);
}

export async function saveSetting(key: string, value: string | null): Promise<void> {
  const k = `askfolio.${key}`;
  if (Platform.OS === "web") {
    if (value) globalThis.localStorage?.setItem(k, value);
    else globalThis.localStorage?.removeItem(k);
    return;
  }
  if (value) await SecureStore.setItemAsync(k, value);
  else await SecureStore.deleteItemAsync(k);
}
