// 小标签：等宽、大写、品牌色。用在页面类型、区块名上方，每屏不超过一两处
export function Eyebrow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`font-mono text-xs tracking-[0.08em] text-brand uppercase ${className}`}>{children}</p>;
}
