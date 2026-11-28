/**
 * 登录并同意用 AI 之后, 还没回答过「关于你」(也没跳过) → 打开 app/about-you.tsx. 每次打开 App 最多问一次.
 *   不挡着进 App: 后台取一次, 取不到 (断网) 就算了, 下次打开再看
 *   **等落到四个标签页之一再打开**: 登录成功那一刻, 登录页 → 首页 → 学习页还在自己跳转 (index.tsx 的 Redirect),
 *   这时打开会被后面的跳转盖掉 (2026-11-29 真机上遇到: 同意过 AI 的人一登录就进 App, 取到结果时正好在跳转中).
 *   分享进来的上传 (/share)、扫码登录这些不在标签页上, 也就不会被打断
 * 回答或跳过以后 (markLearnerProfileAnswered), 这次打开就不再问.
 */

import { router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { getLearnerProfile } from "@/api/client";

// 四个标签页 (app/(tabs)/): 只在这里打开
const TABS = new Set(["/learn", "/ask", "/library", "/me"]);

// 这次打开 App 已经查过的用户 (换了账号要重新查)
const checked = new Set<string>();

let answeredThisSession = false;

/** 回答或跳过以后调: 这次打开 App 不再问 */
export function markLearnerProfileAnswered() {
  answeredThisSession = true;
}

export function LearnerProfileBridge({ userId }: { userId: string | null }) {
  const path = usePathname();
  // 查到「还没回答」, 等落到标签页再打开
  const [due, setDue] = useState(false);

  useEffect(() => {
    if (!userId || checked.has(userId) || answeredThisSession) return;
    checked.add(userId);
    getLearnerProfile()
      .then((p) => setDue(!p.answered))
      .catch(() => checked.delete(userId)); // 没取到: 下次再试 (userId 变了或者重新打开)
  }, [userId]);

  useEffect(() => {
    if (!due || answeredThisSession || !TABS.has(path)) return;
    setDue(false);
    router.push("/about-you");
  }, [due, path]);

  return null;
}
