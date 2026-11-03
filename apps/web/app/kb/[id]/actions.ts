"use server";

/**
 * 知识库详情页的 Server Actions：上传、重试。
 *
 * 和 Day 1 的 createKnowledgeBaseAction 的区别：上传会有**预期内的失败**
 * （文件类型不对 415、太大 413）。这类错误要返回给表单显示，而不是 throw ——
 * throw 会冒泡到错误边界，整个页面变成错误页，用户连「换个文件再试」的机会都没有。
 * 所以这里配合 useActionState：返回一个状态对象，表单根据它显示提示。
 */

import { revalidatePath } from "next/cache";
import { ApiError, retryDocument, uploadDocument } from "@/lib/api";

export type UploadState = { ok?: string; error?: string };

export async function uploadDocumentAction(
  kbId: string,
  _prev: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a file to upload." };
  }

  try {
    const { document, created } = await uploadDocument(kbId, file);
    revalidatePath(`/kb/${kbId}`);
    return created
      ? { ok: `Uploaded ${document.filename}. Indexing in the background…` }
      : { ok: `${document.filename} was already uploaded — no duplicate created.` };
  } catch (e) {
    // 只有「用户能自己解决」的错误才转成提示；其余的（500、网络）照样抛给错误边界
    if (e instanceof ApiError && [404, 413, 415].includes(e.status)) {
      return { error: e.message };
    }
    throw e;
  }
}

export async function retryDocumentAction(kbId: string, docId: string): Promise<void> {
  await retryDocument(docId);
  revalidatePath(`/kb/${kbId}`);
}
