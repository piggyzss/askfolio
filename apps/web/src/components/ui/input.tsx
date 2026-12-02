// 输入框 / 多行输入框 / 搜索框
import { SearchIcon } from "./icons";
import { useT } from "@/components/layout/locale-provider";

// 输入控件的外框 (Input, Textarea, Select 共用)
export const fieldShellClasses =
  "w-full min-w-0 rounded-xl border bg-surface px-3.5 text-sm text-ink outline-none transition";

const FIELD = `${fieldShellClasses} border-line-strong placeholder:text-graphite/60 focus:border-brand focus:ring-3 focus:ring-brand/15 aria-invalid:border-danger`;

const INPUT = `h-10 ${FIELD}`;

export function Input({ className = "", ...props }: React.ComponentProps<"input">) {
  return <input className={`${INPUT} ${className}`} {...props} />;
}

export function Textarea({ className = "", ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={`min-h-20 resize-y py-2.5 leading-relaxed ${FIELD} ${className}`} {...props} />;
}

// 提问框 (composer) 式的外框: 提问框和文档搜索框共用. 悬停边框加深; 聚焦时淡品牌色边框 + 轻轻浮起的阴影.
// interactive=false: 不能输入的时候 (提问框还没有可用的文档), 只留外框, 没有悬停和聚焦效果
export function composerFrameClasses(interactive = true) {
  const states = "hover:border-graphite/40 focus-within:border-brand/50 focus-within:shadow-composer-focus";
  return `border border-line-strong bg-surface transition-[border-color,box-shadow] duration-200 ${interactive ? states : ""}`;
}

/**
 * 搜索框: 两边半圆, 左边放大镜, 外框和提问框同一种 (composerFrameClasses). 知识库列表, 文档列表, 章节目录共用.
 * 宽度和外面的布局由 className 决定 (比如 flex-1, sm:w-64)
 */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  className = "",
  autoFocus = false,
  onKeyDown,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** 给读屏软件的名字 */
  label: string;
  className?: string;
  /** 放在弹窗里时打开就聚焦 (Dialog 认 data-autofocus) */
  autoFocus?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <label className={`flex h-9 min-w-0 items-center gap-2 rounded-full px-3.5 text-graphite ${composerFrameClasses()} ${className}`}>
      <SearchIcon className="size-3.5 shrink-0" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        data-autofocus={autoFocus || undefined}
        placeholder={placeholder}
        aria-label={label}
        className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-graphite/60"
      />
    </label>
  );
}

// 表单项: 标签 + 输入控件 + 提示 / 错误. 错误优先于提示显示.
// 用了 useT() ("Optional" 的文案), 只能在客户端组件里渲染 (表单本来就都是客户端组件)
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
  optional?: boolean;
  hint?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
}) {
  const t = useT().ui;
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline gap-1.5 text-sm font-medium text-ink">
        {label}
        {optional && <span className="text-xs font-normal text-graphite">{t.optional}</span>}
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

// 表单整体的报错 (提交失败): role="alert", 读屏软件会马上读出来. 没有内容时不渲染
export function FormError({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className={`text-sm text-danger ${className}`}>
      {children}
    </p>
  );
}
