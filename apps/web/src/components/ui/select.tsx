"use client";

/**
 * 下拉选择. 原生 <select> 的弹出菜单由操作系统画, 样式改不了, 所以自己做一个 listbox.
 *
 * 自己做就要把原生白送的东西补回来 (WAI-ARIA 的 listbox 模式):
 *   - 按钮 aria-haspopup="listbox" + aria-expanded; 打开后焦点移到列表上
 *   - 列表 role="listbox", 当前高亮项用 aria-activedescendant 指出来 (焦点不在每一项上跳)
 *   - 键盘: ↑ ↓ 移动, Home / End, Enter / 空格选中, Esc 关闭并把焦点还给按钮, Tab 关闭;
 *     按字母跳到下一个以它开头的选项 (原生 select 也是这样)
 *   - 展开的列表要有名字 (label), 读屏软件才知道这是在选什么
 *   - 点外面关闭
 * 表单提交靠一个同名的隐藏 input: 放在 <form> 里和原生 select 一样能被 FormData 取到.
 */

import { useEffect, useId, useRef, useState } from "react";
import { CheckIcon, ChevronLeftIcon } from "./icons";
import { fieldShellClasses } from "./input";

type SelectOption<T extends string> = { value: T; label: string };

export function Select<T extends string>({
  id,
  name,
  label,
  value,
  onChange,
  options,
}: {
  id?: string;
  name?: string;
  /** 列表的可读名称, 通常和外面 <label> 的文字一样 */
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
}) {
  const listId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = options.find((o) => o.value === value) ?? options[0];

  function openList() {
    setActive(Math.max(0, options.indexOf(selected)));
    setOpen(true);
  }

  function close(refocus = true) {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  }

  function choose(index: number) {
    onChange(options[index].value);
    close();
  }

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!listRef.current?.contains(target) && !buttonRef.current?.contains(target)) close(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // 键盘移动时让高亮项保持在可见区域里
  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, listId]);

  function onListKeyDown(e: React.KeyboardEvent) {
    const last = options.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      Home: 0,
      End: last,
    };
    if (e.key in moves) setActive(moves[e.key]);
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      // 按字母: 从当前项的下一个开始找, 按同一个字母可以在同字母开头的选项之间轮换
      const letter = e.key.toLowerCase();
      const order = options.map((_, i) => (active + 1 + i) % options.length);
      const hit = order.find((i) => options[i].label.toLowerCase().startsWith(letter));
      if (hit === undefined) return;
      setActive(hit);
    }
    else if (e.key === "Enter" || e.key === " ") choose(active);
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") close(false);
    else return;
    if (e.key !== "Tab") e.preventDefault();
  }

  return (
    <div className="relative">
      {/* 提交的是显示出来的那一项: value 不在选项里时按钮显示第一项, 提交的也要是它 */}
      {name && <input type="hidden" name={name} value={selected.value} />}
      <button
        ref={buttonRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            openList();
          }
        }}
        className={`flex h-10 items-center justify-between gap-2 text-left ${fieldShellClasses} focus-visible:border-brand ${
          open ? "border-brand" : "border-line-strong hover:border-graphite/40"
        }`}
      >
        <span className="truncate">{selected.label}</span>
        <ChevronLeftIcon
          className={`size-3.5 shrink-0 text-graphite transition-transform duration-200 ${open ? "rotate-90" : "-rotate-90"}`}
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={label}
          tabIndex={-1}
          aria-activedescendant={`${listId}-${active}`}
          onKeyDown={onListKeyDown}
          className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-composer outline-none transition-[opacity,translate] duration-150 ease-out starting:-translate-y-1 starting:opacity-0"
        >
          {options.map((o, i) => {
            const isSelected = o.value === value;
            return (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={isSelected}
                onPointerMove={() => setActive(i)}
                onClick={() => choose(i)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
                  i === active ? "bg-brand-wash" : ""
                } ${isSelected ? "font-medium text-brand" : "text-ink"}`}
              >
                <span className="truncate">{o.label}</span>
                {isSelected && <CheckIcon className="size-4 shrink-0" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
