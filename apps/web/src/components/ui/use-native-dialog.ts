"use client";

/**
 * 弹窗 (Dialog) 和抽屉 (Drawer) 共用的部分: 把受控的 open 同步到浏览器原生的 <dialog>.
 *
 * 原生 <dialog> 的 showModal() 自带: 遮罩层, Esc 关闭, 焦点锁定在弹窗内, 关闭后焦点回到触发按钮.
 * 这些自己用 div 实现很容易漏 (尤其焦点管理), 所以不引入弹窗库, 也不手写.
 *
 * 两个组件只是长得不一样 (居中的面板 / 贴边的抽屉), 打开, 关闭, 焦点的行为完全一样, 所以写在这里一次.
 */

import { useEffect, useId, useRef, useState } from "react";

export const BACKDROP_MOTION =
  "backdrop:bg-black/0 backdrop:backdrop-blur-none open:backdrop:bg-black/40 open:backdrop:backdrop-blur-[2px] " +
  "starting:open:backdrop:bg-black/0 starting:open:backdrop:backdrop-blur-none " +
  "backdrop:transition-[background-color,backdrop-filter,overlay,display] backdrop:transition-discrete backdrop:duration-200";

export function useNativeDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // 标题的 id 每个弹窗一个: 关闭后内容还挂着, 同一页有两个弹窗时写死的 id 会重复, 读屏软件就会读错标题
  const titleId = useId();

  // 内容在第一次打开后一直挂着: 关闭时 dialog 还要播淡出, 内容不能先没了 (否则淡出的是一个空面板).
  // 每次打开换一个 key, 里面的表单等组件重新挂载 - 上次填了一半的内容, 报错不会留到下一次.
  // (在渲染时根据 open 的变化调整 state, 是 React 文档推荐的写法, 不用 effect 多渲染一轮)
  const [session, setSession] = useState(open ? 1 : 0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession((n) => n + 1);
  }

  // 把 open 同步到原生 dialog: React 的状态是唯一来源
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      // showModal() 会把焦点放到第一个可聚焦的元素上 - 也就是右上角的关闭按钮, React 的 autoFocus 被覆盖.
      // 所以显式聚焦标了 data-autofocus 的元素: 表单里是第一个输入框, 确认框里是 "取消"
      // (危险操作默认停在取消上, 误按回车不会删东西)
      // 没有标记的 (比如登录弹窗) 就聚焦弹窗面板本身: 不给关闭按钮套上焦点框, Tab 一下就进入内容
      (el.querySelector<HTMLElement>("[data-autofocus]") ?? panelRef.current)?.focus();
    }
    if (!open && el.open) el.close();
  }, [open]);

  // 展开到 <dialog> 上的属性
  const dialogProps = {
    ref,
    "aria-labelledby": titleId,
    // 原生关闭 (Esc) 会触发 close 事件: 通知父组件把 open 改回 false, 两边状态保持一致
    onClose,
    // 点到 dialog 元素本身 (而不是里面的内容) = 点到了遮罩
    onClick: (e: React.MouseEvent<HTMLDialogElement>) => e.target === e.currentTarget && onClose(),
  };

  return { dialogProps, panelRef, titleId, session };
}
