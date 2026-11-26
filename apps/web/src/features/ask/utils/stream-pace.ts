/**
 * 开发环境下记录前端收到回答的节奏, 结束时在控制台打一行, 和后端日志里的 "ask pace" 同样的几项
 * (services/api/app/modules/ask/services/ask.py 的 StreamPace): 首字用时, 块数, 每块平均字数, 最长停顿和它停在第几个字.
 *
 * 两边一对就知道停顿来自哪里:
 *   后端那行就有长停顿           → 模型 / 服务商一阵一阵地给
 *   后端均匀, 这里不均匀         → 网络或中间的代理在攒数据
 *   两边都均匀, 页面看着还是卡   → 浏览器渲染跟不上 (回答太长, 每帧重新渲染 Markdown)
 * 线上不打 (createStreamPace 返回 null), 不影响用户.
 */

export type StreamPace = { delta: (text: string) => void; report: () => void };

export function createStreamPace(): StreamPace | null {
  if (process.env.NODE_ENV !== "development") return null;
  const started = performance.now();
  let first = 0;
  let last = 0;
  let chunks = 0;
  let chars = 0;
  let maxGap = 0;
  let maxGapAt = 0;
  return {
    delta(text) {
      const now = performance.now();
      if (!first) first = now;
      else if (now - last > maxGap) [maxGap, maxGapAt] = [now - last, chars];
      last = now;
      chunks += 1;
      chars += text.length;
    },
    report() {
      if (!first) return;
      const s = (ms: number) => `${(ms / 1000).toFixed(2)}s`;
      console.info(
        `[ask pace] ttft=${s(first - started)} total=${s(last - started)} chunks=${chunks} chars=${chars} ` +
          `chars/chunk=${Math.round(chars / chunks)} max_gap=${s(maxGap)}@${maxGapAt}`,
      );
    },
  };
}
