// 输入框 / 多行输入框：白底、灰边框；聚焦时边框变品牌色 + 一圈浅品牌色光晕
const FIELD =
  "w-full min-w-0 rounded-md border border-line-strong bg-surface px-3.5 text-sm text-ink outline-none transition placeholder:text-graphite/60 focus:border-brand focus:ring-3 focus:ring-brand/15 aria-invalid:border-danger";

const INPUT = `h-10 ${FIELD}`;

export function Input({ className = "", ...props }: React.ComponentProps<"input">) {
  return <input className={`${INPUT} ${className}`} {...props} />;
}

export function Textarea({ className = "", ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={`min-h-20 resize-y py-2.5 leading-relaxed ${FIELD} ${className}`} {...props} />;
}

// 表单项：标签 + 输入控件 + 提示 / 错误。错误优先于提示显示
export function Field({
  label,
  htmlFor,
  optional = false,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  // 选填项在标签旁边标一个灰色的 Optional，比在输入框下面写一行提示更好找
  optional?: boolean;
  hint?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline gap-1.5 text-sm font-medium text-ink">
        {label}
        {optional && <span className="text-xs font-normal text-graphite">Optional</span>}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 text-sm text-danger">{error}</p>
      ) : (
        hint && <p className="mt-1.5 text-sm text-graphite">{hint}</p>
      )}
    </div>
  );
}
