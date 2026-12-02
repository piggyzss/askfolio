/**
 * 处理失败的文档显示什么原因: 后端记了给用户看的错误码 (比如字数超了 = DOCUMENT_TOO_LONG) 时显示本地化的那句
 * (core 的 documentFailure + limitMessage: 主句 + 「这份有多少字」); 没有就照旧显示后端的英文原因.
 * 不带文件名: 文档列表的那一行、文档页的标题已经写着是哪一份 (手机的失败卡片没有文件名, 所以那边的句子带)
 */

import { type Document, documentFailure, limitMessage } from "@askfolio/core/api";
import type { Dictionary } from "@askfolio/core/locales";

export function failureText(doc: Pick<Document, "error" | "error_code" | "error_details">, dict: Dictionary): string | null {
  const failure = documentFailure(doc);
  return failure ? limitMessage(failure, dict) : (doc.error ?? null);
}
