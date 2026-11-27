/**
 * 单选卡片: 每个选项是一张卡片, 标题 + 一句 "选了会怎样". 用于选择知识库的可见性.
 *
 * 为什么不用开关 (toggle): "公开" 决定了别人能不能看到你的文档, 后果需要写清楚,
 * 一个开关加一个标签说不清; 两张并排的卡片能把两种后果同时摆在眼前.
 *
 * 用原生 radio 实现, 不需要 JS: 卡片是 <label>, 选中状态靠 CSS 的 :has(:checked),
 * 键盘上下键切换, 表单提交都是浏览器原生行为.
 */

/**
 * 选项卡片的样子 (全站一种): 白底细边框, 悬停边框加深; 选中是品牌色边框 + 一圈淡光晕.
 * 用 JS 控制选中的单选卡片 (Learn 的题型设置, 一轮里的题型选择) 用它; 这里的原生 radio 版本用 has-checked 写同一套
 */
export function optionCardClasses(selected: boolean) {
  return `rounded-2xl border bg-surface transition focus-ring ${
    selected ? "border-brand ring-3 ring-brand/15" : "border-line-strong hover:border-graphite/40"
  }`;
}

type RadioCardOption = {
  value: string;
  label: string;
  /** 选了会怎样; 选项本身已经说清楚时 (模拟卷的选择题) 可以不给 */
  description?: string;
  icon?: React.ReactNode;
};

/**
 * 两种用法:
 *   表单里 (设置页「先用谁」): 给 defaultValue, 不受控, 随表单原生提交
 *   受控 (模拟卷的选择题): 给 value + onChange, 选中状态由调用方保存
 * 有 legend 时外面是 fieldset + legend (看得见的标题); 没有就是 role="radiogroup" 的 div, 名字用 label 给读屏软件
 */
export function RadioCards({
  name,
  options,
  legend,
  label,
  defaultValue,
  value,
  onChange,
}: {
  name: string;
  options: RadioCardOption[];
  legend?: string;
  label?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
}) {
  const cards = (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => (
        <label
          key={o.value}
          className="relative flex cursor-pointer flex-col gap-1 rounded-2xl border border-line-strong bg-surface p-3.5 transition hover:border-graphite/40 has-checked:border-brand has-checked:ring-3 has-checked:ring-brand/15 has-focus-visible:ring-3 has-focus-visible:ring-brand/30"
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            {...(onChange
              ? { checked: value === o.value, onChange: () => onChange(o.value) }
              : { defaultChecked: o.value === defaultValue })}
            className="peer sr-only"
          />
          <span className="flex items-center gap-1.5 text-sm font-medium text-ink peer-checked:text-brand">
            {o.icon}
            {o.label}
          </span>
          {o.description && <span className="text-xs leading-relaxed text-graphite">{o.description}</span>}
        </label>
      ))}
    </div>
  );
  if (!legend) {
    return (
      <div role="radiogroup" aria-label={label}>
        {cards}
      </div>
    );
  }
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink">{legend}</legend>
      {cards}
    </fieldset>
  );
}
