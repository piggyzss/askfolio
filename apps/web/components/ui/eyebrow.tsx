// 品牌色小标签：区块名、页面类型
export function Eyebrow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-xs font-semibold tracking-[0.12em] text-brand uppercase ${className}`}>{children}</p>;
}
