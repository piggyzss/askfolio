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
import { cookies } from "next/headers";
import type { ConfirmResult } from "@/components/ui/confirm-dialog";
import { deleteDocument, retryDocument, uploadDocument } from "@/lib/api/client";
import { type ApiError, ErrorCode, errorMessage, isApiError } from "@/lib/api/errors";
import { formatBytes } from "@/lib/format";
import { UPLOAD_RULES } from "./upload-rules";
import { routes } from "@/lib/routes";
import { SIDEBAR_COOKIE } from "@/lib/sidebar-cookie";

// 每个 action 只把 "用户能自己解决" 的错误转成提示留在页面上 (isApiError 列出的错误码).
// 其余的 (500, 网络) 照样抛给错误边界

/**
 * 上传结果. 成功上传**不返回文字**: 新文档立刻以 "Queued" 出现在列表里, 那就是反馈.
 * 只有需要用户知道的情况才给提示 (页面上以弹出提示显示, 不占版面):
 *   notice - 同一个文件已经上传过, 没有重复创建
 *   error  - 文件类型不对, 太大等用户能自己解决的问题
 * at: 时间戳. 连续两次得到同样的提示时, 状态对象也不同, 弹出提示才会再次出现.
 */
export type UploadState = { notice?: string; error?: string; at?: number };

export async function uploadDocumentAction(
  kbId: string,
  _prev: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a file to upload.", at: Date.now() };
  }

  try {
    const { document, created } = await uploadDocument(kbId, file);
    // 从空知识库的拖放区传的第一个文件: 文档侧栏展开 (哪怕上次在别的知识库收起过),
    // 用户要看着它从 Queued 变成 Ready. 表单里的 openSidebar 只有拖放区带 (见 upload-form.tsx)
    if (formData.get("openSidebar")) {
      (await cookies()).set(SIDEBAR_COOKIE, "open", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    }
    revalidatePath(routes.knowledgeBase(kbId));
    return created
      ? { at: Date.now() }
      : { notice: `${document.filename} was already uploaded. No duplicate was created.`, at: Date.now() };
  } catch (e) {
    if (isApiError(e, ErrorCode.KB_NOT_FOUND, ErrorCode.FILE_TOO_LARGE, ErrorCode.UNSUPPORTED_FILE_TYPE)) {
      return { error: uploadErrorMessage(e, file.name), at: Date.now() };
    }
    throw e;
  }
}

// 上传时提示里带上文件名: 一次可能拖进来好几个文件, 要让用户知道是哪一个不行
function uploadErrorMessage(e: ApiError, filename: string): string {
  if (e.code === ErrorCode.FILE_TOO_LARGE && typeof e.details.max_bytes === "number") {
    return `${filename} is larger than ${formatBytes(e.details.max_bytes)}.`;
  }
  if (e.code === ErrorCode.UNSUPPORTED_FILE_TYPE) {
    return `${filename} isn't supported. Upload ${UPLOAD_RULES.formats} (${UPLOAD_RULES.accept}).`;
  }
  return errorMessage(e);
}

export async function retryDocumentAction(kbId: string, docId: string): Promise<void> {
  try {
    await retryDocument(docId);
  } catch (e) {
    // 已经在重试 / 已经被删了 (比如在另一个标签页里): 刷新列表, 用户看到的就是最新状态, 不用另外提示
    if (!isApiError(e, ErrorCode.DOCUMENT_NOT_RETRYABLE, ErrorCode.DOCUMENT_NOT_FOUND)) throw e;
  }
  revalidatePath(routes.knowledgeBase(kbId));
}

/** 删除文档 (软删除). */
export async function deleteDocumentAction(kbId: string, docId: string): Promise<ConfirmResult> {
  try {
    await deleteDocument(docId);
  } catch (e) {
    // 已经被删掉了 (比如在另一个标签页里): 结果一样, 刷新列表即可
    if (!isApiError(e, ErrorCode.DOCUMENT_NOT_FOUND)) throw e;
  }
  revalidatePath(routes.knowledgeBase(kbId));
}
