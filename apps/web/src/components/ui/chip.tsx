/**
 * 可点的小胶囊: 一排里点一个, 把它的值填进别处 (比如设置页的模型建议).
 * 传了 selected 就是 "能选中" 的标签 (带 aria-pressed, 读屏软件能读出是否已按下), 选中时淡品牌色高亮;
 * 不传就是普通的一次性按钮 (比如建议问题), 没有 aria-pressed.
 * mono: 等宽字体, 适合模型名这类 "代码一样的短文本"; 普通短句 (建议问题) 传 mono={false}.
 *
 * 和 Badge / Tag 的区别: 那两个只是展示, 不能点; Chip 是按钮.
 */
export function Chip({
  selected,
  mono = true,
  className = "",
  children,
  ...props
}: Omit<React.ComponentProps<"button">, "type"> & { selected?: boolean; mono?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`rounded-full border text-xs transition focus-ring ${mono ? "px-2.5 py-0.5 font-mono" : "px-3 py-1"} ${
        selected === true ? "border-brand/30 bg-brand/10 text-brand" : "border-line text-graphite hover:border-line-strong hover:text-ink"
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
