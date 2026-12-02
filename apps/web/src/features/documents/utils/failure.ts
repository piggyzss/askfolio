/**
 * 处理失败的文档显示什么原因 (原因怎么归类在 core documents.ts 的 failureReason, 手机一样):
 * 后端记了给用户看的错误码 (比如字数超了) 时显示本地化的那句 (limitMessage: 主句 + 「这份有多少字」);
 * 没有文字 / 原文件丢了换成人话; 其他照旧显示后端的原因.
 * 不带文件名: 文档列表的那一行、文档页的标题已经写着是哪一份 (手机的失败卡片没有文件名, 所以那边的句子带)
 */

import { type Document, limitMessage } from "@askfolio/core/api";
import { failureReason } from "@askfolio/core/documents";
import type { Dictionary } from "@askfolio/core/locales";

export function failureText(doc: Pick<Document, "error" | "error_code" | "error_details">, dict: Dictionary): string | null {
  const r = failureReason(doc);
  if (r.kind === "limit") return limitMessage(r.failure, dict);
  if (r.kind === "noText") return dict.documents.failure.noText;
  if (r.kind === "missing") return dict.documents.failure.missing;
  return r.error || null;
}
