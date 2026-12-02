"use server";

/**
 * 公共知识库的 Server Actions: 添加、移除 (只动自己的列表; 库本身归平台).
 * 预期内的失败 (到上限、库下架了) 返回给按钮显示, 不抛给错误边界.
 */

import { revalidatePath } from "next/cache";
import { ErrorCode } from "@askfolio/core/api";
import { addPublicLibrary, removePublicLibrary } from "@/lib/api/client";
import { type ActionResult, attempt, attemptVoid } from "@/lib/action-result";
import { routes } from "@/lib/routes";

function refresh(kbId: string) {
  revalidatePath(routes.home);
  revalidatePath(routes.publicLibraries);
  revalidatePath(routes.knowledgeBase(kbId));
}

export async function addPublicLibraryAction(kbId: string): Promise<ActionResult> {
  const result = await attempt(() => addPublicLibrary(kbId), [ErrorCode.PUBLIC_LIBRARY_LIMIT, ErrorCode.KB_NOT_FOUND]);
  if (!result.ok) return result;
  refresh(kbId);
  return { ok: true, data: null };
}

/** eraseRecords: 同时删掉我在这个库里的提问、练习、复习卡 (默认保留, 重新添加就回来) */
export async function removePublicLibraryAction(kbId: string, eraseRecords: boolean): Promise<ActionResult> {
  const result = await attemptVoid(() => removePublicLibrary(kbId, eraseRecords), [ErrorCode.KB_NOT_FOUND]);
  if (result.ok) refresh(kbId);
  return result;
}
