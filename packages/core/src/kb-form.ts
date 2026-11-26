/**
 * 新建 / 设置知识库的字段校验: 网页 (features/knowledge-base/utils/form-schema.ts) 和手机 App (app/new-library.tsx) 共用
 * 这里只是为了即时, 友好的提示; 真正的校验在后端 (knowledge_bases/schemas.py 的 KnowledgeBaseCreate, 上限和这里一样, 失败返回 422).
 */

import type { Dictionary } from "./locales";

export const KB_NAME_MAX = 80;
export const KB_DESCRIPTION_MAX = 500;

export type KbFieldErrors = { name?: string; description?: string };

/** 先去掉首尾空格再查. 没有错返回空对象 */
export function validateKnowledgeBase({ name, description }: { name: string; description: string }, messages: Dictionary["kb"]["validation"]): KbFieldErrors {
  const errors: KbFieldErrors = {};
  const n = name.trim();
  if (!n) errors.name = messages.nameRequired;
  else if (n.length > KB_NAME_MAX) errors.name = messages.nameTooLong;
  if (description.trim().length > KB_DESCRIPTION_MAX) errors.description = messages.descriptionTooLong;
  return errors;
}
