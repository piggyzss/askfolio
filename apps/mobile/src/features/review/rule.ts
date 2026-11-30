/**
 * 什么时候请用户评分 (纯函数, 单独测; 存取和弹窗在 prompt.ts).
 *   一轮全对通关, 或者累计做完第 3 轮 (含以后) 时问; 每个 App 版本最多问一次
 *   苹果自己还会限流 (同一个人一年最多弹 3 次, 已经评过的不再弹), 所以这里只管「挑个好时机」, 不管次数上限
 */

export type ReviewState = {
  /** 累计做完了几轮 (这台手机上, 不分版本) */
  rounds: number;
  /** 上次请求评分时的 App 版本; 没请求过是 null */
  askedVersion: string | null;
};

export const EMPTY_REVIEW_STATE: ReviewState = { rounds: 0, askedVersion: null };

/** 第几轮做完时开始问 (没全对过的人) */
export const ROUNDS_BEFORE_ASKING = 3;

/** 做完一轮: 返回新的状态, 以及这次要不要请求评分 */
export function onRoundFinished(state: ReviewState, perfect: boolean, version: string): { state: ReviewState; ask: boolean } {
  const rounds = state.rounds + 1;
  const ask = state.askedVersion !== version && (perfect || rounds >= ROUNDS_BEFORE_ASKING);
  return { state: { rounds, askedVersion: ask ? version : state.askedVersion }, ask };
}

/** 存储里读出来的东西可能是旧格式 / 坏的: 读不懂就当没有 */
export function parseReviewState(raw: string | null): ReviewState {
  if (!raw) return EMPTY_REVIEW_STATE;
  try {
    const v = JSON.parse(raw) as Partial<ReviewState>;
    return {
      rounds: typeof v.rounds === "number" && v.rounds >= 0 ? Math.floor(v.rounds) : 0,
      askedVersion: typeof v.askedVersion === "string" ? v.askedVersion : null,
    };
  } catch {
    return EMPTY_REVIEW_STATE;
  }
}
