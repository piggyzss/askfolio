/**
 * 流式回答「匀速打字」(和网页 apps/web/src/features/ask/hooks/use-typewriter.ts 同一个做法, 速度规则共用 @askfolio/core/playback):
 * 模型和网络给字是一阵一阵的 (停一两秒, 再一下子来一大段), 直接显示就是「卡住 → 猛吐一大段」.
 * 这里先攒一点再开始, 然后按平均来字速度匀速露出, 积压多了加快、快吐完了放慢, 流结束后约 0.8 秒吐完.
 * 按时间算 (dt), 60Hz 和 120Hz 的屏幕一样快. 只在有字要吐时跑, 吐完就停 (不让每帧空转费电).
 * 新的一问 (回答清空) 直接对齐, 不倒着删.
 * 切到别的标签再回来 (useFocusEffect): 离开时回答已经结束 → 直接显示全文; 还没结束 → 重新启动循环.
 *   切走时系统可能停掉逐帧回调, 循环以为自己还在跑, 回来不会再启动, 回答就停在半截 (作者遇到过).
 * 时间一律用 performance.now(): 逐帧回调传进来的时间戳和它不一定是同一个时钟, 混着减会算出负数, 进度往回倒.
 * 和网页不同: 系统开了「减弱动态效果」也照样匀速打字 —— 字一段段露出不是会让人晕的动效, 不打字反而一卡一卡的.
 */

import { playbackSpeed } from "@askfolio/core/playback";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

export function useTypewriter(target: string, done: boolean): string {
  const [shown, setShown] = useState(target);
  // 播放状态放在 ref 里: 每帧都要读写, 放 state 会每帧多渲染一次
  const play = useRef({ pos: target.length, text: target, firstAt: 0, raf: 0, last: 0 });
  const latest = useRef({ target, done });

  const tick = useRef(() => {
    const now = performance.now();
    const p = play.current;
    const dt = Math.max(0, Math.min((now - p.last) / 1000, 0.1)); // 切到后台再回来时 dt 很大, 封顶, 不一下子跳一大段; 不会是负数
    p.last = now;
    const { target, done } = latest.current;
    const backlog = target.length - p.pos;
    if (backlog <= 0 || p.firstAt === 0) {
      p.raf = 0;
      return;
    }
    const speed = playbackSpeed({ received: target.length, backlog, elapsed: (now - p.firstAt) / 1000, started: p.pos > 0, done });
    if (speed > 0) {
      p.pos = Math.min(target.length, p.pos + speed * dt);
      const n = Math.floor(p.pos);
      if (n !== p.text.length) {
        p.text = target.slice(0, n);
        setShown(p.text);
      }
    }
    p.raf = requestAnimationFrame(tick.current);
  });

  useEffect(() => {
    latest.current = { target, done };
    const p = play.current;
    if (!target.startsWith(p.text)) {
      p.pos = target.length;
      p.text = target;
      p.firstAt = 0;
      setShown(target);
      return;
    }
    if (p.firstAt === 0 && target.length > p.text.length) p.firstAt = performance.now();
    if (p.raf === 0 && target.length > p.pos) {
      p.last = performance.now();
      p.raf = requestAnimationFrame(tick.current);
    }
  }, [target, done]);

  // 回到这个标签: 回答已经结束就直接显示全文; 还在出字就把循环重新启动 (切走时它可能被停掉了)
  useFocusEffect(
    useCallback(() => {
      const p = play.current;
      const { target, done } = latest.current;
      cancelAnimationFrame(p.raf);
      p.raf = 0;
      if (done) {
        p.pos = target.length;
        p.text = target;
        setShown(target);
      } else if (target.length > p.pos) {
        p.last = performance.now();
        p.raf = requestAnimationFrame(tick.current);
      }
    }, []),
  );

  useEffect(() => () => cancelAnimationFrame(play.current.raf), []);
  return shown;
}
