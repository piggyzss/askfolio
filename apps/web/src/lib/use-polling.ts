"use client";

/**
 * 轮询: 每隔一段时间做一件事 (问一次状态, 刷新一次页面, 秒表走一格), 直到不再需要.
 *
 * 为什么不直接 setInterval: setInterval 不等上一次做完, 网络慢时请求会叠在一起;
 * 这里用一串 setTimeout, 上一次 (包括它的 await) 做完才开始等下一次, 同一时刻最多一个请求在路上.
 *
 * fn 拿到一个 AbortSignal: 轮询停了 (enabled 变 false / 组件卸载) 之后, 还在路上的那一次回来时
 * signal.aborted 是 true, 调用方据此不再改状态 (免得旧结果盖掉新状态).
 * fn 总是用最新的那个 (放在 ref 里), 所以 fn 依赖的值变了不会重新开始计时.
 */

import { useEffect, useRef } from "react";

export type PollingOptions = {
  /** 第一次等多久再做, 默认和 ms 一样 (有的地方想马上看一眼, 比如 400ms 后先问一次) */
  firstDelay?: number;
};

type PollFn = (signal: AbortSignal) => void | Promise<void>;

/** 不依赖 React 的部分: 开始轮询, 返回停止的函数 (单元测试测的是它) */
export function startPolling(fn: PollFn, ms: number, { firstDelay = ms }: PollingOptions = {}): () => void {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const tick = async () => {
    try {
      await fn(controller.signal);
    } catch {
      // 一次失败 (网络抖了) 不停下: 等下一次再试. 需要提示用户的错误由 fn 自己处理
    }
    if (!controller.signal.aborted) timer = setTimeout(tick, ms);
  };
  timer = setTimeout(tick, firstDelay);
  return () => {
    controller.abort();
    clearTimeout(timer);
  };
}

/**
 * enabled 为 true 时每 ms 毫秒调一次 fn; 变成 false 或组件卸载就停.
 * enabled 从 false 变回 true 会重新开始 (先等 firstDelay).
 */
export function usePolling(fn: PollFn, ms: number, enabled = true, { firstDelay }: PollingOptions = {}) {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => {
    if (!enabled) return;
    return startPolling((signal) => latest.current(signal), ms, { firstDelay });
  }, [enabled, ms, firstDelay]);
}
