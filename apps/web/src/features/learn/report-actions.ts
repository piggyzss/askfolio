"use server";

/**
 * 学习报告的 Server Action: 生成一份 (后端算数字, 平台模型写两三句点评, 存一份快照), 然后刷新报告页.
 * 不抛错, 返回 { ok } 或者给用户看的错误: 生成失败要留在页面上, 让用户再点一次.
 */

import { revalidatePath } from "next/cache";
import { errorMessage, isApiError } from "@askfolio/core/api";
import { generateReport } from "@/lib/api/client";
import { getLocale, getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

export async function generateReportAction(kbId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await generateReport(kbId, await getLocale());
  } catch (e) {
    const t = await getT();
    return { ok: false, error: isApiError(e) ? errorMessage(e, t) : t.errors.codes.internal };
  }
  revalidatePath(routes.knowledgeBaseReport(kbId));
  return { ok: true };
}
