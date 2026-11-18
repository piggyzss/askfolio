/**
 * "创建知识库" 和 "知识库设置" 共用的表单: 字段解析 + 校验 + 返回给表单的状态.
 *
 * 这里的校验只是为了即时, 友好的提示; 真正的校验在后端 (Pydantic, 失败返回 422).
 * Server Action 是公开的 HTTP 端点, 任何人都能绕过前端直接打它, 所以后端那道校验不能省.
 */

import type { Visibility } from "@/lib/api/client";
import type { Dictionary } from "@askfolio/core/locales";

export type KnowledgeBaseFormState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: { name?: string; description?: string };
};

export type KnowledgeBaseFormValues = { name: string; description: string; visibility: Visibility };

/** messages: 校验提示的文案 (t.kb.validation), 由 Server Action 按这次请求的语言传进来 */
export function parseKnowledgeBaseForm(
  formData: FormData,
  messages: Dictionary["kb"]["validation"],
): { values: KnowledgeBaseFormValues } | { errors: KnowledgeBaseFormState } {
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const visibility: Visibility = formData.get("visibility") === "public" ? "public" : "private";

  const fieldErrors: KnowledgeBaseFormState["fieldErrors"] = {};
  if (!name) fieldErrors.name = messages.nameRequired;
  else if (name.length > 80) fieldErrors.name = messages.nameTooLong;
  if (description.length > 500) fieldErrors.description = messages.descriptionTooLong;

  return Object.keys(fieldErrors).length ? { errors: { fieldErrors } } : { values: { name, description, visibility } };
}
