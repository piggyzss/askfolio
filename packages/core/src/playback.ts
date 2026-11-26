/**
 * 打字机的播放速度 (每秒露出多少个字), 纯函数, 网页和手机的 use-typewriter.ts 每帧调用 (两端同一套节奏); 规则说明见网页那个文件开头.
 * 返回 0 表示还在缓冲, 先不播.
 */

const START_CHARS = 24;
const START_MS = 300;
const MIN_RATE = 30;
const MAX_RATE = 250;
const TARGET_LAG_S = 0.4;
const FINISH_S = 0.8;
const FINISH_MAX_RATE = MAX_RATE * 3;

export function playbackSpeed({
  received,
  backlog,
  elapsed,
  started,
  done,
}: {
  /** 一共收到了多少个字 */
  received: number;
  /** 还没露出来的字数 */
  backlog: number;
  /** 从第一个字到现在过了多少秒 */
  elapsed: number;
  /** 已经开始播了 (露出过字) */
  started: boolean;
  /** 流已经结束 */
  done: boolean;
}): number {
  if (backlog <= 0) return 0;
  if (!started && !done && backlog < START_CHARS && elapsed * 1000 < START_MS) return 0;
  const avg = Math.min(MAX_RATE, Math.max(MIN_RATE, received / Math.max(elapsed, 0.3)));
  const lag = backlog / avg;
  const speed = avg * Math.min(2, Math.max(0.5, lag / TARGET_LAG_S));
  return done ? Math.max(speed, Math.min(backlog / FINISH_S, FINISH_MAX_RATE)) : speed;
}
