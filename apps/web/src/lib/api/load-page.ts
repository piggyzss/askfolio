/**
 * 页面 (Server Component) 取数的统一出口: 把 "取不到" 翻译成页面该做的事.
 *
 *   KB_NOT_FOUND / DOCUMENT_NOT_FOUND → 404 页 (不存在, 或不是你的 - 后端本来就不区分)
 *   UNAUTHORIZED                      → 去登录, 登录完回到当前页
 *   其他                              → 照常抛出, 交给错误边界
 *
 * notFound() 和 redirect() 都是靠抛特殊异常实现的, 所以放在 catch 里也能正常生效.
 */

import { notFound, redirect } from "next/navigation";
import { routes } from "@/lib/routes";
import { ErrorCode, isApiError } from "@askfolio/core/api";

export async function loadPage<T>(load: Promise<T>, currentPath: string): Promise<T> {
  try {
    return await load;
  } catch (e) {
    if (isApiError(e, ErrorCode.KB_NOT_FOUND, ErrorCode.DOCUMENT_NOT_FOUND)) notFound();
    if (isApiError(e, ErrorCode.UNAUTHORIZED)) redirect(routes.login(currentPath));
    throw e;
  }
}
