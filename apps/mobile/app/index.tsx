/**
 * 入口: 按登录状态分流 (这几个页面都有自己的地址, 根地址只负责分流):
 *   已登录 → 学习首页 (还没同意把数据发给 AI 就先去 ai-consent); 没登录 → 第一次是三页介绍 (welcome), 进过登录页以后直接到登录页 (login)
 */

import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { loadSetting } from "@/auth/storage";
import { useSession } from "@/auth/session";
import { useAiConsent } from "@/features/consent/ai-consent";
import { INTRO_SEEN_KEY } from "@/features/welcome/seen";

export default function Index() {
  const signedIn = useSession().status === "signedIn";
  const consented = useAiConsent().status === "given";
  // 读本机记录要一小会儿 (读完之前不跳, 免得介绍页一闪)
  const [seen, setSeen] = useState<boolean | null>(null);
  useEffect(() => {
    loadSetting(INTRO_SEEN_KEY)
      .then((v) => setSeen(v !== null))
      .catch(() => setSeen(false));
  }, []);
  if (signedIn) return <Redirect href={consented ? "/learn" : "/ai-consent"} />;
  if (seen === null) return null;
  return <Redirect href={seen ? "/login" : "/welcome"} />;
}
