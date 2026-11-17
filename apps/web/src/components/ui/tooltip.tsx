"use client";

/**
 * 悬停提示: 全站统一的黑底白字小气泡 (和首页 New 按钮同一个颜色 primary; 深色模式下是淡紫底深色字).
 * 上传按钮的格式说明, 文档 "还在处理" 的说明, 提问框的 ⓘ 都用它, 不在别处另写气泡.
 *
 * 什么时候显示 (纯 CSS, 不需要 JS 状态):
 *   - 鼠标悬停在触发元素上
 *   - 用键盘 Tab 到触发元素上 (:focus-visible)
 * 鼠标点击后**不**显示: 点完按钮焦点留在按钮上, 如果按 "有焦点就显示" (focus-within), 鼠标移开了气泡还挂在页面上.
 * focus-visible 只在键盘操作时成立, 正好区分这两种情况.
 *
 * 用法: children 是一个函数, 拿到气泡的 id, 放到触发元素的 aria-describedby 上 (屏幕阅读器会念出提示):
 *   <Tooltip content="Upload a file">{(id) => <button aria-describedby={id}>…</button>}</Tooltip>
 * 也可以直接传元素: 触发元素已经有 aria-label (说明就是名字) 时不用关联;
 * 要关联又在 Server Component 里用 (函数不能从服务端传给客户端组件) 时加 describe, 这里给那个元素补上 aria-describedby:
 *   <Tooltip describe content="…"><span tabIndex={0}>…</span></Tooltip>
 * 只放纯文字: 气泡在鼠标移开时就消失, 里面放链接会点不到.
 */

import { cloneElement, isValidElement, useId } from "react";

const PLACEMENT = {
  "bottom-start": "top-full left-0",
  "bottom-end": "top-full right-0",
};

export function Tooltip({
  content,
  placement = "bottom-start",
  wide = false,
  bubbleClassName = "",
  className = "",
  id: givenId,
  describe = false,
  children,
}: {
  content: React.ReactNode;
  /** 气泡在触发元素下方, 和它左对齐 (start) 还是右对齐 (end): 靠近屏幕哪边, 就往反方向展开 */
  placement?: keyof typeof PLACEMENT;
  /** 多行说明 (固定宽度, 自动换行); 不传是一行短提示 (不换行) */
  wide?: boolean;
  /** 位置的特殊情况 (比如手机和桌面往不同方向展开), 会覆盖 placement */
  bubbleClassName?: string;
  className?: string;
  /** 气泡的 id: 触发元素在 Tooltip 外面时 (比如分段选择的选项里的 ⓘ), 由外面生成, 外面的元素用它关联说明 */
  id?: string;
  /** children 是一个元素时, 给它补上 aria-describedby (读屏软件会念出提示) */
  describe?: boolean;
  children: React.ReactNode | ((tooltipId: string) => React.ReactNode);
}) {
  const ownId = useId();
  const id = givenId ?? ownId;
  return (
    <span className={`group/tip relative inline-flex ${className}`}>
      {typeof children === "function"
        ? children(id)
        : describe && isValidElement<{ "aria-describedby"?: string }>(children)
          ? cloneElement(children, { "aria-describedby": id })
          : children}
      <span
        role="tooltip"
        id={id}
        className={`pointer-events-none absolute z-30 mt-2 rounded-xl bg-primary px-3 py-2 text-xs leading-relaxed font-normal tracking-normal text-on-fill opacity-0 shadow-composer transition-opacity duration-150 group-hover/tip:opacity-100 group-has-[:focus-visible]/tip:opacity-100 ${
          wide ? "w-64" : "flex items-center gap-2 whitespace-nowrap"
        } ${bubbleClassName || PLACEMENT[placement]}`}
      >
        {content}
      </span>
    </span>
  );
}
