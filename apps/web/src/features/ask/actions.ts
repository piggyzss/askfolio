"use server";

/**
 * 问答历史的 Server Action: History 抽屉打开时, 以及点 "Show earlier" 时调用.
 *
 * 为什么不由页面 (服务端) 先取好再传进来: 历史在这一页上会变 - 刚问完的问题要马上出现在抽屉里.
 * 页面上取的那份到下次刷新之前都是旧的; 每次打开抽屉现取, 永远是最新的, 也不用在本地拼新记录.
 */

import { listAskHistory } from "@/lib/api/client";

export async function loadHistoryAction(kbId: string, before?: string) {
  return listAskHistory(kbId, before);
}
