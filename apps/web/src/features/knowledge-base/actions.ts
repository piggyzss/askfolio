"use server";

/**
 * Server Actions.
 *
 * "use server" 标记的函数运行在服务端, 但可以被客户端组件当普通函数调用 -
 * Next.js 在背后帮你生成了一个 POST 端点.
 *
 * Server Actions 和 Route Handlers 的区别:
 *   Route Handler 是你自己定义的 HTTP 端点, 适合给外部调用, 需要自定义协议的场景.
 *   Server Action 是 "表单提交 / 变更数据" 的专用通道, 和 revalidate 天然集成.
 *   关键共同点: **两者都必须自己做鉴权和校验**. Server Action 看起来像本地函数调用,
 *   但它实际是一个公开的 HTTP 端点, 任何人都能构造请求直接打它.
 *
 * 返回形状: 弹窗和按钮用的返回 ActionResult (lib/action-result.ts), 文案由浏览器按错误码拼;
 * 新建 / 修改知识库是 useActionState 的表单, 返回表单状态 (KnowledgeBaseFormState: 还带每个字段的提示),
 * 文字在这里按请求的语言拼好.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  buildGraph,
  createKnowledgeBase,
  deleteKnowledgeBase,
  getShare,
  type KnowledgeBaseShare,
  leaveShare,
  startSharing,
  stopSharing,
  updateKnowledgeBase,
  getLearnerProfile,
} from "@/lib/api/client";
import { defaultPurpose, type Purpose } from "@askfolio/core/learner-profile";
import { ErrorCode, errorMessage } from "@askfolio/core/api";
import { type ActionResult, attempt, attemptVoid } from "@/lib/action-result";
import { getT } from "@/lib/i18n-server";
import { type KnowledgeBaseFormState, parseKnowledgeBaseForm } from "./utils/form-schema";
import { routes } from "@/lib/routes";

/**
 * 新建知识库. 成功后直接跳到新知识库的页面 - 用户建完下一步就是上传文档.
 * 失败 (字段不合法, 后端 422) 返回错误状态, 留在弹窗里显示.
 */
export async function createKnowledgeBaseAction(
  _prev: KnowledgeBaseFormState,
  formData: FormData,
): Promise<KnowledgeBaseFormState> {
  const t = await getT();
  const parsed = parseKnowledgeBaseForm(formData, t.kb.validation);
  if ("errors" in parsed) return parsed.errors;

  const created = await attempt(() => createKnowledgeBase(parsed.values), [ErrorCode.VALIDATION_FAILED]);
  if (!created.ok) return { error: t.kb.validation.checkFields };
  // 首页列表的数据变了, 下次访问要重新取 (D9 讲缓存时会回来看这一行).
  // "layout": 连同布局一起 (桌面 App 的侧栏也列着知识库, 在布局里)
  revalidatePath(routes.home, "layout");
  // redirect 放在 attempt 外面: 它是靠抛一个特殊异常实现的 (attempt 虽然会放它过去, 但跳转是成功之后的事, 写在外面更清楚)
  redirect(routes.knowledgeBase(created.data.id));
}

/** 新建知识库的「用来做什么」默认选哪个: 「关于你」里的第一项用途; 没选过 / 取不到 = 不预选 */
export async function defaultPurposeAction(): Promise<Purpose | null> {
  return defaultPurpose(await getLearnerProfile().catch(() => null));
}

/** 修改名称 / 描述 / 可见性 / 用途. 成功返回 ok, 由表单关掉弹窗. */
export async function updateKnowledgeBaseAction(
  kbId: string,
  _prev: KnowledgeBaseFormState,
  formData: FormData,
): Promise<KnowledgeBaseFormState> {
  const t = await getT();
  const parsed = parseKnowledgeBaseForm(formData, t.kb.validation);
  if ("errors" in parsed) return parsed.errors;
  const result = await attemptVoid(
    () => updateKnowledgeBase(kbId, parsed.values),
    [ErrorCode.KB_NOT_FOUND, ErrorCode.VALIDATION_FAILED],
  );
  if (!result.ok) return { error: errorMessage(result.error, t) };
  revalidatePath(routes.knowledgeBase(kbId));
  revalidatePath(routes.home, "layout");
  return { ok: true };
}

/** 删除知识库 (软删除), 然后回首页. */
export async function deleteKnowledgeBaseAction(kbId: string): Promise<ActionResult> {
  const result = await attemptVoid(() => deleteKnowledgeBase(kbId), [ErrorCode.KB_NOT_FOUND]);
  if (!result.ok) return result;
  revalidatePath(routes.home, "layout");
  redirect(routes.home);
}

// - 分享链接 -

export async function getShareAction(kbId: string): Promise<ActionResult<KnowledgeBaseShare>> {
  return attempt(() => getShare(kbId));
}

export async function startShareAction(kbId: string): Promise<ActionResult<KnowledgeBaseShare>> {
  return attempt(() => startSharing(kbId));
}

export async function stopShareAction(kbId: string): Promise<ActionResult> {
  return attemptVoid(() => stopSharing(kbId));
}

/** 读者退出: 回首页 (这个知识库已经看不到了) */
export async function leaveShareAction(kbId: string): Promise<ActionResult> {
  const result = await attemptVoid(() => leaveShare(kbId));
  if (!result.ok) return result;
  revalidatePath(routes.home);
  redirect(routes.home);
}

// - 知识点图谱 (GraphRAG): 开始生成, 页面随后轮询 -

export async function buildGraphAction(kbId: string): Promise<ActionResult> {
  const result = await attemptVoid(() => buildGraph(kbId));
  if (result.ok) revalidatePath(routes.knowledgeBaseGraph(kbId));
  return result;
}
