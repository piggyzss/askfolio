"use client";

/**
 * 记住这台浏览器上次用哪种方式登录 (GitHub / Google / 手机号), 登录页上给那种方式标一个 "上次使用".
 *
 * 为什么要它: 不同的登录方式是不同的账号 (不做账号绑定, 见 docs/ideas/account/account-linking.md).
 * 用户忘了上次用的是哪个, 换一种登录, 就会进到一个空账号里, 以为东西丢了. 标出来就不容易选错.
 *
 * 只存在浏览器里 (localStorage): 不涉及后端, 换一台电脑就没有了 (那时也没法知道).
 * 点了登录就记下, 不等登录成功: 授权中途取消的情况很少, 记错了也只是一个提示.
 */

import { useEffect, useState } from "react";

const METHODS = ["github", "google", "phone"] as const;
export type SignInMethod = (typeof METHODS)[number];

const KEY = "askfolio.lastSignIn";
const isMethod = (value: string | null): value is SignInMethod => METHODS.some((m) => m === value);

export function rememberSignIn(method: SignInMethod): void {
  try {
    localStorage.setItem(KEY, method);
  } catch {
    // 无痕模式 / 禁用了存储: 不记, 不影响登录
  }
}

/** 上次的登录方式; 没有记录 (第一次来, 存储不可用) 是 null. 挂载后才读, 服务端渲染和第一次渲染一致 */
export function useLastSignIn(): SignInMethod | null {
  const [last, setLast] = useState<SignInMethod | null>(null);
  useEffect(() => {
    try {
      const value = localStorage.getItem(KEY);
      if (isMethod(value)) setLast(value);
    } catch {
      // 读不了就当没有
    }
  }, []);
  return last;
}
