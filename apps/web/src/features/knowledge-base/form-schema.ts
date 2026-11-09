/**
 * "创建知识库" 和 "知识库设置" 共用的表单: 字段解析 + 校验 + 返回给表单的状态.
 *
 * 这里的校验只是为了即时, 友好的提示; 真正的校验在后端 (Pydantic, 失败返回 422).
 * Server Action 是公开的 HTTP 端点, 任何人都能绕过前端直接打它, 所以后端那道校验不能省.
 */

import type { Visibility } from "@/lib/api/client";

export type KnowledgeBaseFormState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: { name?: string; description?: string };
};

export type KnowledgeBaseFormValues = { name: string; description: string; visibility: Visibility };

export function parseKnowledgeBaseForm(
  formData: FormData,
): { values: KnowledgeBaseFormValues } | { errors: KnowledgeBaseFormState } {
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const visibility: Visibility = formData.get("visibility") === "public" ? "public" : "private";

  const fieldErrors: KnowledgeBaseFormState["fieldErrors"] = {};
  if (!name) fieldErrors.name = "Give it a name.";
  else if (name.length > 80) fieldErrors.name = "Keep the name under 80 characters.";
  if (description.length > 500) fieldErrors.description = "Keep the description under 500 characters.";

  return Object.keys(fieldErrors).length ? { errors: { fieldErrors } } : { values: { name, description, visibility } };
}
