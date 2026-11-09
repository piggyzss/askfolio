// "正在输入" 的三个点. 服务端组件和客户端组件都能用 (没有状态, 不加 "use client").
// className 里给大小和颜色 (如 "size-1.5 bg-graphite"): 不同地方大小不同, 不在这里写死
export function TypingDots({ className }: { className: string }) {
  return [0, 1, 2].map((i) => (
    <span key={i} className={`animate-typing rounded-full ${className}`} style={{ animationDelay: `${i * 0.15}s` }} />
  ));
}
