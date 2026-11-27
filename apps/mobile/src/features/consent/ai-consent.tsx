/**
 * 第一次用 AI 之前征得同意 (App Store 审核指南 5.1.2(i): 把个人数据发给第三方 AI 前, 要说清楚并让用户明确同意).
 *
 * 登录后先看一页说明 (app/ai-consent.tsx): 发出去什么、发给谁、用来做什么; 点「同意并继续」才进 App.
 * 同意记在本机 (每台手机问一次, 退出登录不清). 存的是版本号: 发给谁变了 (比如换了免费回答的模型),
 * 把 VERSION 加一, 所有人下次打开会再问一次.
 */

import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { loadSetting, saveSetting } from "@/auth/storage";

const KEY = "ai-consent";
const VERSION = "3"; // 2: 加了拍照上传 (整页照片发给 Gemini 识别), 2026-11-25; 3: 加了入库审核 (文档发给 OpenAI 查违法内容), 2026-11-27

type Consent = { status: "loading" | "needed" | "given"; agree: () => Promise<void> };

const ConsentContext = createContext<Consent>({ status: "loading", agree: async () => {} });

export function AiConsentProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Consent["status"]>("loading");
  useEffect(() => {
    loadSetting(KEY)
      .then((v) => setStatus(v === VERSION ? "given" : "needed"))
      .catch(() => setStatus("needed"));
  }, []);
  const agree = useCallback(async () => {
    await saveSetting(KEY, VERSION).catch(() => null); // 存不下也放行: 下次打开再问一次而已
    setStatus("given");
  }, []);
  return <ConsentContext.Provider value={{ status, agree }}>{children}</ConsentContext.Provider>;
}

export function useAiConsent(): Consent {
  return useContext(ConsentContext);
}
