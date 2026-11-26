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
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ConfirmResult } from "@/components/ui/confirm-dialog";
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
} from "@/lib/api/client";
import { ErrorCode, errorMessage, isApiError } from "@askfolio/core/api";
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

  let id: string;
  try {
    id = (await createKnowledgeBase(parsed.values)).id;
  } catch (e) {
    if (isApiError(e, ErrorCode.VALIDATION_FAILED)) return { error: t.kb.validation.checkFields };
    throw e;
  }
  // 首页列表的数据变了, 下次访问要重新取 (D9 讲缓存时会回来看这一行).
  // "layout": 连同布局一起 (桌面 App 的侧栏也列着知识库, 在布局里)
  revalidatePath(routes.home, "layout");
  // redirect 放在 try 外面: 它是靠抛一个特殊异常实现的, 放在 try 里会被上面的 catch 吃掉
  redirect(routes.knowledgeBase(id));
}

/** 修改名称 / 描述 / 可见性. 成功返回 ok, 由表单关掉弹窗. */
export async function updateKnowledgeBaseAction(
  kbId: string,
  _prev: KnowledgeBaseFormState,
  formData: FormData,
): Promise<KnowledgeBaseFormState> {
  const parsed = parseKnowledgeBaseForm(formData, (await getT()).kb.validation);
  if ("errors" in parsed) return parsed.errors;
  try {
    await updateKnowledgeBase(kbId, parsed.values);
  } catch (e) {
    if (isApiError(e, ErrorCode.KB_NOT_FOUND, ErrorCode.VALIDATION_FAILED)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  revalidatePath(routes.knowledgeBase(kbId));
  revalidatePath(routes.home, "layout");
  return { ok: true };
}

/** 删除知识库 (软删除), 然后回首页. */
export async function deleteKnowledgeBaseAction(kbId: string): Promise<ConfirmResult> {
  try {
    await deleteKnowledgeBase(kbId);
  } catch (e) {
    if (isApiError(e, ErrorCode.KB_NOT_FOUND)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  revalidatePath(routes.home, "layout");
  redirect(routes.home);
}

// - 分享链接 -

export async function getShareAction(kbId: string): Promise<KnowledgeBaseShare | null> {
  try {
    return await getShare(kbId);
  } catch (e) {
    if (isApiError(e)) return null;
    throw e;
  }
}

export async function startShareAction(kbId: string): Promise<KnowledgeBaseShare | { error: string }> {
  try {
    return await startSharing(kbId);
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
}

export async function stopShareAction(kbId: string): Promise<ConfirmResult> {
  try {
    await stopSharing(kbId);
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
}

/** 读者退出: 回首页 (这个知识库已经看不到了) */
export async function leaveShareAction(kbId: string): Promise<ConfirmResult> {
  try {
    await leaveShare(kbId);
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  revalidatePath(routes.home);
  redirect(routes.home);
}

// - 知识点图谱 (GraphRAG): 开始生成, 页面随后轮询 -

export async function buildGraphAction(kbId: string): Promise<{ error: string } | null> {
  try {
    await buildGraph(kbId);
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  revalidatePath(routes.knowledgeBaseGraph(kbId));
  return null;
}

