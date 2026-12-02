/**
 * 加油包的 App 内购买 (苹果 StoreKit 2, 经 expo-iap). 只在 iPhone 上; 安卓和网页预览显示「下一个版本上线」.
 *
 *   App 打开 (登录了、开着星星)  startPurchases(): 连上 App Store, 开始听「买成了」
 *   加油包页面                    loadPacks(): 取三包的本地价格 (App Store 按地区给, 比如 ¥6)
 *   点价格                        buy(id): 弹出苹果的付款框
 *   买成了 (苹果通知过来)          交易的 JWS 交给后端 POST /me/stars/purchases → 验过签名, 加进「购买」
 *                                 → 后端成功了才 finishTransaction (告诉苹果这笔处理完了)
 *
 * 为什么后端成功了才 finish: 没 finish 的交易, 苹果每次打开 App 都会再通知一次.
 * 断网、后端出错时就留着, 下次打开 App 自动补上, 用户付了钱一定能拿到星星. 后端同一笔交易只加一次, 重放也不会多加.
 *
 * expo-iap 是原生模块: 没打进包里的 (旧的开发包、网页预览) require 会失败, 一律当作「这里买不了」.
 */

import { ErrorCode, isApiError } from "@askfolio/core/api";
import { STAR_PACKS } from "@askfolio/core/stars";
import { Platform } from "react-native";
import { redeemStarPurchase } from "@/api/client";
import { refreshStars } from "./store";

type Iap = typeof import("expo-iap");
type Purchase = import("expo-iap").Purchase;

const SKUS: string[] = STAR_PACKS.map((p) => p.productId);

let iap: Iap | null | undefined;
function module(): Iap | null {
  if (iap !== undefined) return iap;
  if (Platform.OS !== "ios") return (iap = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    iap = require("expo-iap") as Iap;
  } catch {
    iap = null;
  }
  return iap;
}

/** 这台设备上能不能买 (iPhone + 包里有这个模块) */
export function canBuy(): boolean {
  return module() !== null;
}

export type PurchaseEvent =
  | { kind: "added"; stars: number }
  | { kind: "failed"; error: unknown }
  | { kind: "cancelled" };

const listeners = new Set<(e: PurchaseEvent) => void>();
/** 加油包页面听买的结果 (加了几颗 / 出错 / 取消了) */
export function onPurchase(listener: (e: PurchaseEvent) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const emit = (e: PurchaseEvent) => listeners.forEach((l) => l(e));

let started: Promise<void> | null = null;

/** 登录后调一次: 连上 App Store, 开始听交易 (包括上次没处理完、这次重放过来的) */
export function startPurchases(): Promise<void> {
  const m = module();
  if (!m) return Promise.resolve();
  started ??= (async () => {
    try {
      await m.initConnection();
    } catch {
      started = null; // 连不上 (比如没登录 App Store): 下次再试
      return;
    }
    m.purchaseUpdatedListener((purchase) => void settle(m, purchase));
    m.purchaseErrorListener((error) => {
      emit(error.code === m.ErrorCode.UserCancelled ? { kind: "cancelled" } : { kind: "failed", error });
    });
  })();
  return started;
}

async function settle(m: Iap, purchase: Purchase) {
  if (!SKUS.includes(purchase.productId) || !purchase.purchaseToken) return;
  try {
    const result = await redeemStarPurchase(purchase.purchaseToken);
    await m.finishTransaction({ purchase, isConsumable: true });
    void refreshStars();
    emit({ kind: "added", stars: result.stars });
  } catch (error) {
    // 这笔已经算给了别的账号: 留着也没用, 了结掉; 其他错误 (断网、验不过) 留着, 下次打开 App 再试
    if (isApiError(error, ErrorCode.PURCHASE_TAKEN)) await m.finishTransaction({ purchase, isConsumable: true }).catch(() => undefined);
    emit({ kind: "failed", error });
  }
}

/** 三包在 App Store 的本地价格 (商品 ID → 「¥6.00」这样的字); 取不到就是空的, 页面用美元初稿 */
export async function loadPrices(): Promise<Record<string, string>> {
  const m = module();
  if (!m) return {};
  await startPurchases();
  try {
    const products = (await m.fetchProducts({ skus: SKUS, type: "in-app" })) ?? [];
    return Object.fromEntries(products.map((p) => [p.id, p.displayPrice]));
  } catch {
    return {};
  }
}

/** 弹出苹果的付款框; 结果从 onPurchase 来 */
export async function buy(productId: string): Promise<void> {
  const m = module();
  if (!m) return;
  await startPurchases();
  await m.requestPurchase({ request: { apple: { sku: productId } }, type: "in-app" });
}
