"use client";

/**
 * 全站的竖向滚动条: 浮在内容上面, 滚动时才出现, 可以拖.
 *
 * 为什么不直接给原生滚动条写样式: Chrome 里一旦用 ::-webkit-scrollbar 改了样式, 滚动条就变成 "占位的",
 * 哪怕画成透明, 也会在容器右边一直空出一条 - 搜索框不再居中, 抽屉顶栏右边缺一块.
 * CSS 做不到 "浮在内容上面" 的原生滚动条, 所以把原生的竖向滚动条隐藏 (globals.css, 宽度 0, 不占位置),
 * 由这个组件画一个.
 *
 * 一个组件管全站: scroll 事件不冒泡, 在 document 上用捕获阶段监听, 哪个元素在滚就画在哪个元素的右边缘.
 * 组件里什么都不用写, 新加的滚动区域自动生效.
 *
 * 弹窗 / 抽屉是原生 <dialog>, 在浏览器的 "顶层" 里, 画在 body 上的东西会被它盖住 -
 * 所以滚动的元素在 dialog 里时, 滑块渲染进那个 dialog (createPortal), 位置按 dialog 算.
 *
 * 只管竖向. 横向的 (很宽的代码块, 表格) 还是原生的, 样式在 globals.css.
 * Firefox 没有 ::-webkit-scrollbar, 隐藏不了原生的, 用它自己的细滚动条, 这个组件不启用.
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const HIDE_AFTER_MS = 1000;
const MIN_THUMB = 28; // 内容很长时滑块也不会小到抓不住
const INSET = 3; // 滑块离容器上下右边缘的距离

type Thumb = { host: Element; top: number; left: number; height: number };

// 要滚动的元素: 整页滚动时事件目标是 document, 真正滚的是 <html>
function scrollerOf(target: EventTarget | null): Element | null {
  if (target === document) return document.scrollingElement;
  return target instanceof Element ? target : null;
}

function measure(el: Element): Thumb | null {
  const range = el.scrollHeight - el.clientHeight;
  if (range <= 1) return null;
  const page = el === document.scrollingElement;
  const host = page ? document.body : (el.closest("dialog") ?? document.body);
  const box = page ? { top: 0, left: 0, height: innerHeight, right: document.documentElement.clientWidth } : visibleBox(el);
  // 在 dialog 里: 坐标换算成相对 dialog 的 (dialog 是滑块的定位参照)
  const origin = host instanceof HTMLDialogElement ? host.getBoundingClientRect() : { top: 0, left: 0 };
  const track = box.height - INSET * 2;
  const height = Math.max(MIN_THUMB, (track * el.clientHeight) / el.scrollHeight);
  const top = box.top + INSET + ((track - height) * el.scrollTop) / range;
  return { host, top: top - origin.top, left: box.right - INSET - 6 - origin.left, height };
}

// 元素可见部分 (去掉边框)
function visibleBox(el: Element) {
  const r = el.getBoundingClientRect();
  const top = r.top + el.clientTop;
  return { top, left: r.left, height: el.clientHeight, right: r.left + el.clientLeft + el.clientWidth };
}

export function OverlayScrollbar() {
  const [thumb, setThumb] = useState<Thumb | null>(null);
  const [shown, setShown] = useState(false);
  const activeRef = useRef<Element | null>(null);
  const hideRef = useRef(0);
  const holdRef = useRef(false); // 鼠标在滑块上 / 正在拖: 不自动隐藏

  useEffect(() => {
    if (!CSS.supports("selector(::-webkit-scrollbar)")) return;
    document.documentElement.classList.add("overlay-scrollbar");

    function scheduleHide() {
      clearTimeout(hideRef.current);
      hideRef.current = window.setTimeout(() => {
        if (!holdRef.current) setShown(false);
      }, HIDE_AFTER_MS);
    }
    function onScroll(e: Event) {
      const el = scrollerOf(e.target);
      if (!el) return;
      const next = measure(el);
      if (!next) return;
      activeRef.current = el;
      setThumb(next);
      setShown(true);
      scheduleHide();
    }
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      document.documentElement.classList.remove("overlay-scrollbar");
      clearTimeout(hideRef.current);
    };
  }, []);

  // 拖动滑块: 鼠标移动的距离按 "内容可滚范围 / 滑块可移动范围" 放大成滚动距离
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const el = activeRef.current;
    if (!el || !thumb) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    holdRef.current = true;
    const startY = e.clientY;
    const startTop = el.scrollTop;
    const box = el === document.scrollingElement ? innerHeight : el.clientHeight;
    const ratio = (el.scrollHeight - el.clientHeight) / (box - INSET * 2 - thumb.height);
    const move = (ev: PointerEvent) => {
      el.scrollTop = startTop + (ev.clientY - startY) * ratio;
    };
    const up = () => {
      holdRef.current = false;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      clearTimeout(hideRef.current);
      hideRef.current = window.setTimeout(() => setShown(false), HIDE_AFTER_MS);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  if (!thumb || !thumb.host.isConnected) return null;
  const inDialog = thumb.host instanceof HTMLDialogElement;
  return createPortal(
    <div
      aria-hidden="true"
      onPointerDown={onPointerDown}
      onPointerEnter={() => {
        holdRef.current = true;
        setShown(true);
      }}
      onPointerLeave={() => {
        holdRef.current = false;
        hideRef.current = window.setTimeout(() => setShown(false), HIDE_AFTER_MS);
      }}
      style={{ top: thumb.top, left: thumb.left, height: thumb.height }}
      className={`${inDialog ? "absolute" : "fixed"} z-[60] w-1.5 cursor-default rounded-full bg-line-strong transition-[opacity,width,background-color] duration-200 hover:bg-graphite/55 ${
        shown ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    />,
    thumb.host,
  );
}
