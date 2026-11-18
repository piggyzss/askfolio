/**
 * GitHub / Google 登录: 借网页走完 OAuth, 网页交回一次性登录码 (流程见 apps/web/src/lib/auth/mobile.ts).
 *
 * openAuthSessionAsync 打开的是**系统的**登录浏览器 (iOS 的 ASWebAuthenticationSession, 安卓的 Custom Tabs),
 * 不是 App 里嵌的网页: 用户看得到真实地址栏, App 也读不到他输入的密码. Google 不允许在嵌入的网页里登录.
 * 浏览器跳到 redirectUri (askfolio://auth, Expo Go 里是 exp://…/--/auth) 时自动关掉, 把地址交回这里.
 */

import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { signInWithCode } from "@/api/client";
import { WEB_URL } from "@/config";

const toBase64url = (base64: string) => base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function randomVerifier(): string {
  // 32 字节随机数 → 43 个 base64url 字符, 符合 PKCE 对 verifier 的要求 (43-128 个)
  const bytes = Crypto.getRandomBytes(32);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return toBase64url(btoa(binary));
}

async function challengeOf(verifier: string): Promise<string> {
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  return toBase64url(digest);
}

export class SignInCancelled extends Error {}

export async function signInWithProvider(provider: "github" | "google") {
  const verifier = randomVerifier();
  const redirectUri = Linking.createURL("auth");
  const params = new URLSearchParams({ provider, code_challenge: await challengeOf(verifier), redirect_uri: redirectUri });
  const result = await WebBrowser.openAuthSessionAsync(`${WEB_URL}/mobile/sign-in?${params}`, redirectUri);
  if (result.type !== "success") throw new SignInCancelled(result.type);
  const back = new URL(result.url);
  const code = back.searchParams.get("code");
  if (!code) throw new Error(back.searchParams.get("error") ?? "no code");
  return signInWithCode(code, verifier);
}
