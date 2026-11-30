/**
 * 请用户在 App Store 评分: 用系统自带的评分弹窗 (expo-store-review → SKStoreReviewController).
 *   什么时候问见 rule.ts; 这里只负责记数和弹出
 *   弹不弹最终由苹果决定 (一年最多 3 次、评过的不弹); TestFlight 装的包里永远不弹, 开发版里每次都弹
 *   出错 (没有商店、存储读不了) 一律安静地算了: 评分不能打断练习
 */

import * as SecureStore from "expo-secure-store";
import * as StoreReview from "expo-store-review";
import { Platform } from "react-native";
import { APP_VERSION } from "@/config";
import { onRoundFinished, parseReviewState } from "./rule";

const KEY = "askfolio.review";

/** 做完一轮时调: 记一笔, 返回这次要不要请求评分 */
export function noteRoundFinished(perfect: boolean): boolean {
  if (Platform.OS === "web") return false;
  try {
    const { state, ask } = onRoundFinished(parseReviewState(SecureStore.getItem(KEY)), perfect, APP_VERSION);
    SecureStore.setItem(KEY, JSON.stringify(state));
    return ask;
  } catch {
    return false;
  }
}

/** 弹出系统的评分弹窗 (设备不支持就什么都不做) */
export async function requestReview(): Promise<void> {
  try {
    if (await StoreReview.hasAction()) await StoreReview.requestReview();
  } catch {
    // 安静地算了
  }
}
