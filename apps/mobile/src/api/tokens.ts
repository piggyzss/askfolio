/**
 * 令牌的管理 (纯逻辑, 不碰界面): 内存里的访问令牌 + 安全存储里的刷新令牌, 以及 "续期".
 *
 * 续期必须**同一时间只有一个** (single-flight): 访问令牌过期时, 页面上可能同时有好几个请求失败.
 * 如果它们各自拿同一个刷新令牌去续, 后端会看到 "同一个令牌用了两次" = 被偷了, 把整个登录作废
 * (见 services/api/app/modules/auth/services/sessions.py 的 refresh). 所以第一个请求去续, 其余的等它的结果.
 */

import { ErrorCode, isApiError, type SignedInUser, type TokenPair } from "@askfolio/core/api";

export type Session = { user: SignedInUser };

type Store = {
  load(): Promise<string | null>;
  save(token: string | null): Promise<void>;
};

/** refresh 由调用方传入 (真的发请求的那个函数): 方便测试, 也避免这里依赖网络层 */
export function createTokenKeeper(store: Store, refresh: (refreshToken: string) => Promise<TokenPair>) {
  let access: string | null = null;
  let inflight: Promise<TokenPair | null> | null = null;
  const listeners = new Set<(user: SignedInUser | null) => void>();

  const emit = (user: SignedInUser | null) => listeners.forEach((l) => l(user));

  async function accept(pair: TokenPair): Promise<SignedInUser> {
    access = pair.access_token;
    await store.save(pair.refresh_token);
    emit(pair.user);
    return pair.user;
  }

  async function clear(): Promise<void> {
    access = null;
    await store.save(null);
    emit(null);
  }

  /** 续一次. 正在续就等同一个结果. 续不了 (刷新令牌失效) 返回 null 并清掉登录 */
  function renew(): Promise<TokenPair | null> {
    inflight ??= (async () => {
      try {
        const token = await store.load();
        if (!token) return null;
        const pair = await refresh(token);
        await accept(pair);
        return pair;
      } catch (e) {
        if (isSessionGone(e)) await clear();
        throw e;
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  }

  return {
    accessToken: () => access,
    accept,
    clear,
    renew,
    /** 改了昵称 / 头像: 令牌不变, 只把新的用户资料告诉界面 */
    updateUser: (user: SignedInUser) => emit(user),
    onChange(listener: (user: SignedInUser | null) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type TokenKeeper = ReturnType<typeof createTokenKeeper>;

/** 刷新令牌已经不能用了 (不是网络问题): 要重新登录 */
function isSessionGone(e: unknown): boolean {
  return isApiError(e, ErrorCode.SESSION_EXPIRED);
}
