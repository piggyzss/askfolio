/**
 * 分段选择: 一个白底胶囊里排着几个选项, 选中的那个铺一层浅底. 几个选项里选一个, 选了立刻生效.
 * 用在文档抽屉的 Preview / Source, 设置页的回答语言, 长度, 回答长度上限.
 *
 * 选项多 (超过 4, 5 个) 或每个选项需要解释时, 用 RadioCards.
 * 读屏软件按单选组读 (radiogroup + radio + aria-checked).
 */

type Option<T> = { value: T; label: React.ReactNode };

export function Segmented<T extends string | number | null>({
  label,
  options,
  value,
  onChange,
  size = "sm",
}: {
  /** 给读屏软件的名字 (界面上通常旁边已经有标题) */
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "xs" | "sm";
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex max-w-full gap-0.5 rounded-full border border-line bg-surface p-0.5"
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`rounded-full transition focus-ring shrink-0 whitespace-nowrap ${size === "xs" ? "px-3 py-1 text-xs" : "px-2.5 py-1.5 text-sm sm:px-3.5"} ${
              on ? "bg-ink/[0.06] font-medium text-ink" : "text-graphite hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
