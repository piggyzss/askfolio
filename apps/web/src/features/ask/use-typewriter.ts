"use client";

/**
 * 让流式回答 "匀速打字": 服务端是一段一段推过来的 (一次几个到几十个字), 直接显示会一截一截地蹦.
 * 这里把收到的全文当作目标, 每一帧 (requestAnimationFrame, 约 60 次/秒) 往外多露出几个字.
 *
 * 每帧露出多少跟 "还欠多少" 成正比 (至少 2 个): 来得快就吐得快, 不会越落越远;
 * 流结束后剩下的字也会在几百毫秒内追上.
 * 目标变短 (新的一问, 回答清空) 时直接跟上, 不倒着删.
 * 系统开了 "减少动态效果" 就不做动画, 收到什么显示什么.
 */

import { useEffect, useRef, useState } from "react";

export function useTypewriter(target: string): string {
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);

  useEffect(() => {
    // 新的一问 (目标变短或换了内容): 直接对齐, 不做动画
    if (!target.startsWith(shownRef.current) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shownRef.current = target;
      setShown(target);
      return;
    }
    let frame = 0;
    const tick = () => {
      const backlog = target.length - shownRef.current.length;
      if (backlog <= 0) return;
      const step = Math.max(2, Math.ceil(backlog / 12));
      shownRef.current = target.slice(0, shownRef.current.length + step);
      setShown(shownRef.current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return shown;
}
