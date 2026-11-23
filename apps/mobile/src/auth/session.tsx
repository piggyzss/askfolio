/**
 * 登录状态: 界面只关心三种 —— 还在确认 (App 刚打开, 正在用存着的刷新令牌续期) / 没登录 / 已登录 (是谁).
 * 令牌本身不进界面: 由 api/tokens.ts 管, 它一变 (登录, 续期, 被踢下线) 就通知这里.
 */

import type { SignedInUser } from "@askfolio/core/api";
import { displayName as coreDisplayName } from "@askfolio/core/user";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { tokens } from "@/api/client";

type State = { status: "loading" } | { status: "signedOut" } | { status: "signedIn"; user: SignedInUser };

const SessionContext = createContext<State>({ status: "loading" });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const off = tokens.onChange((user) => setState(user ? { status: "signedIn", user } : { status: "signedOut" }));
    // App 刚打开: 有存着的刷新令牌就续一次 (同时拿到用户), 没有就是没登录.
    // 网络不通时也先当没登录处理, 用户重新登录即可 (刷新令牌还在, 下次打开会再试)
    tokens
      .renew()
      .then((pair) => !pair && setState({ status: "signedOut" }))
      .catch(() => setState({ status: "signedOut" }));
    return () => {
      off();
    };
  }, []);

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);

/** 没名字的手机号用户显示 "用户 8000" */
export function displayName(user: SignedInUser, phoneUser: (last4: string) => string): string {
  return coreDisplayName({ name: user.name, phoneLast4: user.phone_last4 }, phoneUser);
}
