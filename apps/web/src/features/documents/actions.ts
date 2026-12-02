"use server";

/**
 * 文档的 Server Actions: 上传, 重试, 删除.
 * 权限由后端判断 (只有主人能做这些); 页面上不给访客显示这些入口, 只是体验, 不是防线.
 *
 * 和 Day 1 的 createKnowledgeBaseAction 的区别: 上传会有**预期内的失败**
 * (文件类型不对, 太大). 这类错误要返回给表单显示, 而不是 throw -
 * throw 会冒泡到错误边界, 整个页面变成错误页, 用户连 "换个文件再试" 的机会都没有.
 * 所以这里配合 useActionState: 返回一个状态对象, 表单根据它显示提示.
 */

import { revalidatePath } from "next/cache";
import { deleteDocument, getImportQuotas, importWebPage, retryDocument, uploadDocument } from "@/lib/api/client";
import { ErrorCode, limitNotice } from "@askfolio/core/api";
import { type ActionError, type ActionResult, attempt, attemptVoid, fail } from "@/lib/action-result";
import { formatBytes } from "@askfolio/core/format";
import { getFeatures } from "@/lib/features";
import { getT } from "@/lib/i18n-server";
import type { Dictionary } from "@askfolio/core/locales";
import { UPLOAD_RULES } from "./utils/upload-rules";
import { routes } from "@/lib/routes";

// 每个 action 只把 "用户能自己解决" 的错误转成提示留在页面上 (attempt 的第二个参数列出的错误码).
// 其余的 (500, 网络) 照样抛给错误边界

/**
 * 上传结果. 成功上传**不返回文字**: 新文档立刻以 "Queued" 出现在列表里, 那就是反馈.
 * 只有需要用户知道的情况才给提示 (页面上以弹出提示显示, 不占版面):
 *   notice - 同一个文件已经上传过, 没有重复创建
 *   error  - 文件类型不对, 太大等用户能自己解决的问题
 * at: 时间戳. 连续两次得到同样的提示时, 状态对象也不同, 弹出提示才会再次出现.
 */
export type UploadState = { notice?: string; error?: string; at?: number; /** 超了订阅能放宽的上限 (字数), 并且后端开着「升级」 */ upgrade?: boolean };

export async function uploadDocumentAction(
  kbId: string,
  _prev: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const dict = await getT();
  const t = dict.documents.upload;
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: t.chooseFile, at: Date.now() };
  }

  const result = await attempt(
    () => uploadDocument(kbId, file),
    [ErrorCode.KB_NOT_FOUND, ErrorCode.FILE_TOO_LARGE, ErrorCode.UNSUPPORTED_FILE_TYPE, ErrorCode.DOCUMENT_TOO_LONG],
  );
  if (!result.ok) {
    const { text, upgrade } = limitNotice(result.error, dict, (await getFeatures()).upgrade_offer);
    return { error: uploadErrorMessage(result.error, file.name, text, t), at: Date.now(), upgrade };
  }
  const { document, created } = result.data;
  revalidatePath(routes.knowledgeBase(kbId));
  return created ? { at: Date.now() } : { notice: t.duplicate(document.filename), at: Date.now() };
}

// 上传时提示里带上文件名: 一次可能拖进来好几个文件, 要让用户知道是哪一个不行 (文件太大 / 格式不支持有自己的句子)
function uploadErrorMessage(e: ActionError, filename: string, message: string, t: Dictionary["documents"]["upload"]): string {
  if (e.code === ErrorCode.FILE_TOO_LARGE && typeof e.details?.max_bytes === "number") {
    return t.tooLarge(filename, formatBytes(e.details.max_bytes));
  }
  if (e.code === ErrorCode.UNSUPPORTED_FILE_TYPE) {
    return t.unsupported(filename, t.formats, UPLOAD_RULES.accept);
  }
  return `${filename}: ${message}`;
}

/**
 * 从网页导入. 弹窗自己管输入框和提示 (失败时网址留在框里, 改一下再试), 所以返回 ActionResult, 文案由弹窗按错误码拼.
 * 成功时 data 是 "已经导入过" 的提示 (没有就是 null): 新文档以 "Queued" 出现在列表里, 那就是反馈.
 */
export async function importWebPageAction(kbId: string, url: string): Promise<ActionResult<{ duplicate: string | null }>> {
  const trimmed = url.trim();
  if (!trimmed) return fail(ErrorCode.VALIDATION_FAILED);
  const result = await attempt(
    () => importWebPage(kbId, trimmed),
    [ErrorCode.KB_NOT_FOUND, ErrorCode.WEB_PAGE_NOT_IMPORTABLE, ErrorCode.FILE_TOO_LARGE, ErrorCode.VALIDATION_FAILED],
  );
  if (!result.ok) return result;
  revalidatePath(routes.knowledgeBase(kbId));
  const { document, created } = result.data;
  return { ok: true, data: { duplicate: created ? null : (await getT()).documents.webImport.duplicate(document.filename) } };
}

export async function retryDocumentAction(kbId: string, docId: string): Promise<void> {
  // 已经在重试 / 已经被删了 (比如在另一个标签页里): 刷新列表, 用户看到的就是最新状态, 不用另外提示
  await attemptVoid(() => retryDocument(docId), [ErrorCode.DOCUMENT_NOT_RETRYABLE, ErrorCode.DOCUMENT_NOT_FOUND]);
  revalidatePath(routes.knowledgeBase(kbId));
}

/** 删除文档 (软删除). */
export async function deleteDocumentAction(kbId: string, docId: string): Promise<void> {
  // 已经被删掉了 (比如在另一个标签页里): 结果一样, 刷新列表即可
  await attemptVoid(() => deleteDocument(docId), [ErrorCode.DOCUMENT_NOT_FOUND]);
  revalidatePath(routes.knowledgeBase(kbId));
}

/** 拍照和网页导入今天还剩多少: 「添加网页」弹窗打开时取一次, 输入框下面显示「今天还剩 47 / 50」. 取不到就不显示 (不挡导入) */
export async function getImportQuotasAction(): Promise<{ web_imports: { limit: number; used: number } } | null> {
  const result = await attempt(() => getImportQuotas(), []);
  return result.ok ? result.data : null;
}
