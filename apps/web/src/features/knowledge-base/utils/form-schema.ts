/**
 * "创建知识库" 和 "知识库设置" 共用的表单: 字段解析 + 校验 + 返回给表单的状态.
 *
 * 这里的校验只是为了即时, 友好的提示 (规则在 @askfolio/core/kb-form, 和手机 App 共用); 真正的校验在后端 (Pydantic, 失败返回 422).
 * Server Action 是公开的 HTTP 端点, 任何人都能绕过前端直接打它, 所以后端那道校验不能省.
 */

import type { Visibility } from "@/lib/api/client";
import { validateKnowledgeBase } from "@askfolio/core/kb-form";
import { PURPOSES, type Purpose } from "@askfolio/core/learner-profile";
import type { Dictionary } from "@askfolio/core/locales";

export type KnowledgeBaseFormState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: { name?: string; description?: string };
};

/** purpose: 用来做什么. undefined 只出现在新建的预填值里 (表单自己去取「关于你」的默认用途); null = 跟着「关于你」 */
export type KnowledgeBaseFormValues = { name: string; description: string; visibility: Visibility; purpose?: Purpose | null };

/** messages: 校验提示的文案 (t.kb.validation), 由 Server Action 按这次请求的语言传进来 */
export function parseKnowledgeBaseForm(
  formData: FormData,
  messages: Dictionary["kb"]["validation"],
): { values: KnowledgeBaseFormValues } | { errors: KnowledgeBaseFormState } {
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  // 「私有 / 公开」在界面上收起来了 (见 docs/product/design-log.md): 新建一律私有, 改设置也不会改成公开
  const visibility: Visibility = "private";
  // 用途: 只认这四个键, 别的 (空, 乱写的) 都当没选
  const raw = String(formData.get("purpose") ?? "");
  const purpose = PURPOSES.find((p) => p.key === raw)?.key ?? null;

  const fieldErrors = validateKnowledgeBase({ name, description }, messages);

  return Object.keys(fieldErrors).length ? { errors: { fieldErrors } } : { values: { name, description, visibility, purpose } };
}
