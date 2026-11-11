/**
 * 元信息里的数字 (文档数, 块数): 比周围的说明文字大一点 (周围 13px, 数字 14px), 等宽数字; 颜色和周围一样 (只靠字号强调).
 * 日期不用它: 日期只是参考信息, 不需要强调.
 */
export function MetaFigure({ children }: { children: React.ReactNode }) {
  return <span className="text-sm tabular-nums">{children}</span>;
}
