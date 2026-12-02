/**
 * 第一次用 AI 之前征得同意 (App Store 审核指南 5.1.2(i): 把个人数据发给第三方 AI 前, 要说清楚并让用户明确同意).
 * 规则和版本号在 @askfolio/core/consent; 同意记在账号上 (手机或电脑同意一次, 两边都算), 本机也存一份:
 *
 *   本机记着现在这一版           → 直接放行 (不等网络); 顺手补记到账号上 (以前只记在本机的)
 *   本机没有, 登录了              → 问账号 (在电脑上同意过就算), 有就放行并存到本机
 *   都没有                       → 登录后先看一页说明 (app/ai-consent.tsx), 点「同意并继续」才进 App
 *   问账号失败 (断网)             → 当作还没同意, 照样显示说明页 (不会因为断网就跳过)
 */

import { AI_CONSENT_VERSION, hasAiConsent } from "@askfolio/core/consent";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { getAiConsent, setAiConsent } from "@/api/client";
import { loadSetting, saveSetting } from "@/auth/storage";
import { useSession } from "@/auth/session";

const KEY = "ai-consent";

type Consent = { status: "loading" | "needed" | "given"; agree: () => Promise<void> };

const ConsentContext = createContext<Consent>({ status: "loading", agree: async () => {} });

export function AiConsentProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Consent["status"]>("loading");
  const session = useSession();
  const signedIn = session.status === "signedIn";
  useEffect(() => {
    if (session.status === "loading") return;
    let live = true;
    setStatus("loading"); // 刚登录: 问完账号再决定, 不先闪一下说明页
    (async () => {
      const local = await loadSetting(KEY).catch(() => null);
      if (hasAiConsent(local)) {
        if (live) setStatus("given");
        // 以前只记在本机: 补记到账号上 (电脑上就不用再问); 失败了下次打开再补
        if (signedIn) void getAiConsent().then((c) => (hasAiConsent(c.version) ? undefined : setAiConsent(AI_CONSENT_VERSION))).catch(() => undefined);
        return;
      }
      if (!signedIn) return live && setStatus("needed");
      const remote = await getAiConsent().catch(() => null);
      if (hasAiConsent(remote?.version)) await saveSetting(KEY, AI_CONSENT_VERSION).catch(() => null);
      if (live) setStatus(hasAiConsent(remote?.version) ? "given" : "needed");
    })();
    return () => {
      live = false;
    };
  }, [session.status, signedIn]);
  const agree = useCallback(async () => {
    await saveSetting(KEY, AI_CONSENT_VERSION).catch(() => null); // 存不下也放行: 下次打开再问一次而已
    void setAiConsent(AI_CONSENT_VERSION).catch(() => undefined); // 记到账号上 (电脑上就不再问); 失败了下次打开补记
    setStatus("given");
  }, []);
  return <ConsentContext.Provider value={{ status, agree }}>{children}</ConsentContext.Provider>;
}

export function useAiConsent(): Consent {
  return useContext(ConsentContext);
}
