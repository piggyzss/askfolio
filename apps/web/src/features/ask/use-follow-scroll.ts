"use client";

/**
 * 回答生成时整页跟着新出的字往下滚.
 *
 * 面板跟着回答变高, 整页滚动 (左边的文档面板吸顶不动, 见知识库页).
 * 生成时如果回答的末尾就在屏幕底部附近, 页面跟着新出的字往下滚; 用户自己往上翻了 (末尾离屏幕底边超过 80px), 就不打扰他.
 *
 * 用法: ref 挂在回答所在的元素上, content 是屏幕上的回答 (变了就检查要不要滚), 提问时调 follow() 重新开始跟随.
 * active: 面板是不是正被看着 - 隐藏着 (切到了别的标签, 回答还在后台生成) 就不记也不滚: 隐藏的元素没有位置, 算出来的距离没有意义
 */

import { useEffect, useRef } from "react";

export function useFollowScroll<T extends HTMLElement>(content: unknown, active = true) {
  const ref = useRef<T>(null);
  const followRef = useRef(true);

  // "在不在底部" 要在用户滚动时记下来: 等新的字渲染出来再判断就晚了 - 内容已经变长, 永远像是 "不在底部"
  useEffect(() => {
    if (!active) return;
    const onScroll = () => {
      const el = ref.current;
      if (el) followRef.current = el.getBoundingClientRect().bottom - innerHeight < 80;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [active]);

  // 不看 "是否还在生成": 最后一段字和 done 事件常在同一次渲染里到达, 那时已经不算生成中, 最后一段就跟不上了.
  // 改由 followRef 决定: 提问时打开, 用户往上翻时关掉
  // 只在内容变了时检查; active 放在 ref 里读, 它变了不触发: 切回 Ask 时页面不会自己跳一下
  // (这个 effect 写在下面那个之前, 同一次提交里先更新 activeRef)
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(() => {
    const el = ref.current;
    if (!el || !activeRef.current || !followRef.current) return;
    const below = el.getBoundingClientRect().bottom - innerHeight;
    if (below > 0) window.scrollBy(0, below + 16);
  }, [content]);

  return {
    ref,
    follow: () => {
      followRef.current = true;
    },
  };
}
