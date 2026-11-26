/**
 * 通过 Apple 登录 (只在 iPhone 上): 系统弹窗 (面容 ID 确认) → Apple 签的身份令牌 → 后端验 (app/modules/auth/clients/apple.py).
 * nonce: 随机串的 sha256 交给 Apple (写进令牌), 原文交给后端, 后端核对两者 —— 防止偷来的旧令牌被重放.
 * 名字只有第一次授权时 iPhone 才给, 之后是 null (后端只在还没有名字时写入).
 */

import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { signInWithApple as exchange } from "@/api/client";
import { SignInCancelled } from "./oauth";

export const appleSignInAvailable = () => AppleAuthentication.isAvailableAsync();

export async function signInWithApple() {
  const nonce = Crypto.randomUUID() + Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME],
      nonce: hashed,
    });
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") throw new SignInCancelled("cancel");
    throw e;
  }
  if (!credential.identityToken) throw new Error("no identity token");
  const { givenName, familyName } = credential.fullName ?? {};
  const name = [givenName, familyName].filter(Boolean).join(" ") || null;
  return exchange(credential.identityToken, nonce, name);
}
