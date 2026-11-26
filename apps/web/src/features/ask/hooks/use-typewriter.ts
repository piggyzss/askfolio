"use client";

/**
 * 让流式回答 "匀速打字", 把网络的忽快忽慢抹平 (像视频播放器的缓冲).
 *
 * 问题: 模型和网络给字是一阵一阵的 - 停一两秒, 然后一下子来一大段. 如果按 "还欠多少" 决定每帧露出多少,
 * 会原样复现这种节奏: 没字时卡住, 一大段到了就猛吐一阵.
 *
 * 现在的做法:
 *   1. 先攒一点再开始 (24 个字, 或者第一个字到了 300ms): 后面短的停顿就被这点缓冲吸收掉
 *   2. 按 "平均来字速度" 匀速播放, 而不是按积压量: 平均速度 = 收到的字数 / 从第一个字到现在的时间,
 *      限制在 30–250 字/秒 (第一块常常很大, 不限的话一开始会冲得很快)
 *   3. 用播放落后多少来微调: 目标是落后 0.4 秒的内容. 积压多了就加快 (最多 2 倍), 快吐完了就放慢 (最少 0.5 倍),
 *      慢下来比停住好 - 停住就是 "卡住了"
 *   4. 流结束后加快, 争取 0.8 秒吐完剩下的字, 但不超过 750 字/秒 (整段一下子到齐时, 不然第一帧就倒出几百个字)
 * 按时间而不是按帧算 (dt): 60Hz 和 120Hz 的屏幕速度一样.
 *
 * 目标变短 (新的一问, 回答清空) 时直接对齐, 不倒着删.
 * 系统开了 "减少动态效果" 就不做动画, 收到什么显示什么.
 */

import { useEffect, useRef, useState } from "react";
import { playbackSpeed } from "@askfolio/core/playback";

/** instant: 直接显示全文, 不播动画 (面板被隐藏时: 没人看, 不白白每帧刷新) */
export function useTypewriter(target: string, done: boolean, instant = false): string {
  const [shown, setShown] = useState(target);
  // 播放状态放在 ref 里: 每帧都要读写, 放 state 会每帧多渲染一次
  const play = useRef({ pos: target.length, text: target, firstAt: 0, raf: 0, last: 0 });
  const latest = useRef({ target, done });

  // 逐帧推进. 只在有字要吐时跑: 吐完了 (没有积压) 就停下, 不让 requestAnimationFrame 空转 (每秒 60 次, 费电);
  // 来了新字再由下面的 effect 重新启动
  const tick = useRef((now: number) => {
    const p = play.current;
    const dt = Math.min((now - p.last) / 1000, 0.1); // 切到后台再回来时 dt 很大, 封顶, 不一下子跳一大段
    p.last = now;
    const { target, done } = latest.current;
    const backlog = target.length - p.pos;
    if (backlog <= 0 || p.firstAt === 0) {
      p.raf = 0;
      return;
    }
    const speed = playbackSpeed({
      received: target.length,
      backlog,
      elapsed: (now - p.firstAt) / 1000,
      started: p.pos > 0,
      done,
    });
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
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // 新的一问 (回答清空或换了内容): 直接对齐, 重新开始计时
    if (reduced || instant || !target.startsWith(p.text)) {
      p.pos = target.length;
      p.text = target;
      p.firstAt = 0;
      setShown(target);
      return;
    }
    if (p.firstAt === 0 && target.length > p.text.length) p.firstAt = performance.now();
    // 有字要吐而循环没在跑: 启动
    if (p.raf === 0 && target.length > p.pos) {
      p.last = performance.now();
      p.raf = requestAnimationFrame(tick.current);
    }
  }, [target, done, instant]);

  // 卸载时停掉循环
  useEffect(() => () => cancelAnimationFrame(play.current.raf), []);

  return shown;
}
