"use client";

/**
 * 「更多操作」下拉菜单: 一个图标按钮, 点了在它下面弹出一张小白卡, 每项一行 (图标 + 字). 用在知识库标题旁的「···」(设置 / 删除).
 * 点外面、按 Esc、选了一项都会收起; 用键盘时上下键在各项之间移动 (role=menu / menuitem, 读屏念得出来).
 * tone="danger": 删除这类要小心的, 字和图标用砖红 (和 ghost-danger 按钮同一个颜色).
 */

import { useEffect, useRef, useState } from "react";
import { MoreIcon } from "./icons";
import { iconButtonClasses } from "./icon-button";

export type MenuItem = { label: string; icon?: React.ReactNode; tone?: "danger"; onSelect: () => void };

export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    // 打开时焦点落到第一项 (键盘用户直接上下选)
    list.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function move(e: React.KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = [...(list.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(at + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus();
  }

  return (
    <div ref={root} className="relative">
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} className={iconButtonClasses("default", "", "md")} onClick={() => setOpen(!open)}>
        <MoreIcon />
      </button>
      {open && (
        <div ref={list} role="menu" aria-label={label} onKeyDown={move} className="animate-rise absolute right-0 z-30 mt-1.5 w-44 rounded-xl border border-line bg-surface p-1 shadow-card">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                it.onSelect();
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm outline-none hover:bg-brand-wash focus-visible:bg-brand-wash ${it.tone === "danger" ? "text-remove" : "text-ink"}`}
            >
              {it.icon}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
