/**
 * 页面自己取一份数据 (不进共用的 store 的那种: 学习报告、个人资料、模型设置...) 统一用这个, 出错时的样子才一致.
 *
 *   const { data, failed, reload, set } = useLoad(() => getLatestReport(kb), [kb]);
 *     data    undefined = 还没取到; 取到过就一直留着 (再取失败也不清掉, 页面不会突然变空)
 *     failed  最近一次没取到 → 页面显示 ui/load-state.tsx 的「没加载出来 + 再试一次」(还没有数据时)
 *     reload  再取一次 (「再试一次」按钮, 下拉刷新)
 *     set     页面自己改了 (比如保存后接口直接返回了新的), 不用再取
 *   { onFocus: true }: 每次切回这一页都重新取 (网页上可能改过), 而不只是第一次打开
 *
 * 以前各页写 .catch(() => null): 断网时页面一直空着, 学习报告还会显示成「还没有报告」, 引着人去花钱重新生成.
 * 先后发的两次请求, 只认最后一次的结果 (前一次晚回来也不会盖掉新的).
 */

import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

export function useLoad<T>(load: () => Promise<T>, deps: readonly unknown[], { onFocus = false } = {}) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  const reload = useCallback(() => {
    const id = ++latest.current;
    setFailed(false);
    return loadRef
      .current()
      .then((d) => {
        if (id === latest.current) setData(d);
      })
      .catch(() => {
        if (id === latest.current) setFailed(true);
      });
  }, []);

  // deps 变了 (换了知识库 / 文档): 清掉旧的再取, 不拿上一个的数据充数
  useEffect(() => {
    if (onFocus) return;
    setData(undefined);
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deps 由调用方给, 和 useEffect 的用法一样
  }, deps);
  useFocusEffect(
    useCallback(() => {
      if (onFocus) void reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [onFocus, reload, ...deps]),
  );

  return { data, failed, reload, set: setData };
}
