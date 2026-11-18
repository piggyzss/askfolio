/**
 * 当前用户: 页面, Server Action, API 客户端读取登录状态的唯一入口.
 *
 * 不要在别处直接调 auth() 再自己取 session.user.id - 规则 (比如用户 id 的格式) 一改,
 * 就要改好几个地方. 所有 "我是谁, 我能不能做这件事" 都从这里问.
 *
 * 只能在服务端用 (Server Component, Server Action, Route Handler).
 */

import { auth } from "./config";

// phoneLast4: 只有手机号用户有 (没有名字时界面显示 "用户 8000")
export type CurrentUser = { id: string; name: string | null; email: string | null; image: string | null; phoneLast4: string | null };

/** 当前登录用户; 没登录返回 null. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const user = (await auth())?.user;
  if (!user?.id) return null;
  return {
    id: user.id,
    name: user.name ?? null,
    email: user.email ?? null,
    image: user.image ?? null,
    phoneLast4: user.phoneLast4 ?? null,
  };
}

/** 当前登录用户的 id; 没登录返回 null. */
export async function getUserId(): Promise<string | null> {
  return (await getCurrentUser())?.id ?? null;
}

/**
 * 当前用户是不是这个资源的主人 (决定页面上显示不显示 "编辑 / 删除" 入口).
 *
 * 这只是界面判断, 不是权限防线 - 真正的权限在后端 (别人调写接口一样是 404).
 * 以后后端直接返回 can_edit 字段时, 只改这一个函数.
 */
export async function isOwner(resource: { owner_id: string }): Promise<boolean> {
  return resource.owner_id === (await getUserId());
}
