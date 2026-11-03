// 发丝线：代替边框和阴影划分区块，出现时从左向右画出
export function Hairline({ className = "" }: { className?: string }) {
  return <div className={`h-px origin-left animate-draw bg-ink/10 ${className}`} />;
}
