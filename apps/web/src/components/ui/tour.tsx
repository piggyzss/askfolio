"use client";

/**
 * 新手引导: 页面上不同位置依次出现的小气泡, 每个讲一步; 可以 "Next", 也可以随时叉掉.
 *
 *   <Tour id="new-kb" total={3} enabled={...}>      包住整个页面, 管 "现在第几步"
 *     <TourStep step={0} title="..." text="...">     包住要指向的元素, 轮到它时在下面弹出气泡
 *       <UploadForm ... />
 *     </TourStep>
 *   </Tour>
 *
 * 叉掉或走完一遍, 记在 localStorage (按 id), 以后不再出现. localStorage 只在浏览器里有,
 * 所以引导在挂载之后才开始 (服务端渲染时永远是 "没有引导", 不会出现水合不一致).
 */

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { CloseIcon } from "./icons";

type TourState = { step: number | null; total: number; next: () => void; close: () => void };

const TourContext = createContext<TourState | null>(null);

export function Tour({
  id,
  total,
  enabled = true,
  skipFirstWhenDisabled = false,
  children,
}: {
  id: string;
  total: number;
  /** 满足条件才开始 (比如 "知识库还没有文档") */
  enabled?: boolean;
  /** 第一步做完了 (enabled 变成 false) 就自动跳到第二步, 比如用户在第 1 步直接上传了文件 */
  skipFirstWhenDisabled?: boolean;
  children: React.ReactNode;
}) {
  const [step, setStep] = useState<number | null>(null);
  const storageKey = `askfolio.tour.${id}`;

  useEffect(() => {
    if (!enabled) return;
    try {
      if (localStorage.getItem(storageKey)) return;
    } catch {
      return; // 隐私模式等拿不到 localStorage: 宁可不显示, 也不要每次都弹
    }
    setStep(0);
  }, [enabled, storageKey]);

  useEffect(() => {
    if (skipFirstWhenDisabled && !enabled && step === 0) setStep(1);
  }, [enabled, skipFirstWhenDisabled, step]);

  const close = useCallback(() => {
    setStep(null);
    try {
      localStorage.setItem(storageKey, "done");
    } catch {}
  }, [storageKey]);

  const next = useCallback(() => {
    if (step === null) return;
    if (step + 1 >= total) close();
    else setStep(step + 1);
  }, [step, total, close]);

  return <TourContext.Provider value={{ step, total, next, close }}>{children}</TourContext.Provider>;
}

/** 一步引导的内容: 页面写好, 传给要指向的组件 */
export type TourStepProps = { step: number; title: string; text: string };

const PLACEMENT = {
  bottom: { bubble: "top-full left-0 mt-3", caret: "-top-[3px] left-6" },
  // top: 目标下面是会变化的内容 (比如刚上传的文档列表) 时用, 不挡住它
  top: { bubble: "bottom-full left-0 mb-3", caret: "-bottom-[3px] left-6" },
  // bottom-end: 目标在右边缘 (标题栏右侧的按钮), 气泡往左展开, 不超出屏幕
  "bottom-end": { bubble: "top-full right-0 mt-3", caret: "-top-[3px] right-6" },
  // right: 手机上右边放不下, 回到下方.
  // 小角不能落在气泡的圆角 (rounded-2xl, 16px) 上, 否则和弧线拼在一起很难看: 放在左边直线段上 (离顶边 19px),
  // 气泡整体往上提 8px (-top-2), 小角的中心 (19 + 5 - 8 = 16px) 正好对着一个 h-8 按钮的中线.
  // 小角都只往外露一点 (3px 压在气泡里, 露出约 5px 的小尖), 露太多像贴上去的一块方块
  right: {
    bubble: "top-full left-1/2 mt-3 -translate-x-1/2 sm:-top-2 sm:left-full sm:mt-0 sm:ml-3 sm:-translate-x-0",
    caret: "-top-[3px] left-1/2 -translate-x-1/2 sm:top-[19px] sm:-left-[3px] sm:-translate-x-0",
  },
} as const;

export function TourStep({
  step,
  title,
  text,
  side = "bottom",
  children,
}: TourStepProps & {
  /** 气泡出现在目标的哪里 */
  side?: keyof typeof PLACEMENT;
  children: React.ReactNode;
}) {
  const tour = useContext(TourContext);
  const active = tour?.step === step;
  const ref = useRef<HTMLSpanElement>(null);

  // 轮到这一步时把目标滚到视野中间: 几个目标可能隔着一屏
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [active]);

  const place = PLACEMENT[side];

  // 外层用 span: 目标可能是行内元素, div 放在里面不合法.
  return (
    <span ref={ref} className="relative block">
      {children}
      {active && tour && (
        // role="note" 不是 dialog: 气泡不抢焦点, 不困住 Tab, 也不挡住页面 (dialog 的这些行为它都没有, 不能那样声明)
        <span
          role="note"
          aria-label={title}
          // 目标可能在 label 里 (上传拖放区的按钮): 点气泡本身不能触发 label 去打开文件选择框
          onClick={(e) => e.preventDefault()}
          // 品牌紫底 + 白字 (深色模式淡紫底 + 深色字, 都是 token). 普通投影, 不用输入框聚焦时那圈浅色光晕:
          // 光晕包住气泡却包不住小角, 小角看着像贴上去的一块
          className={`absolute z-30 block w-72 max-w-[calc(100vw-2rem)] animate-rise rounded-2xl bg-brand p-4 text-left text-on-fill shadow-composer ${place.bubble}`}
        >
          {/* 小角: 10px 的方块转 45° 压在气泡边上, 露出一半是个小三角. 不加圆角 (加了显得发胖) */}
          <span aria-hidden="true" className={`absolute size-2.5 rotate-45 bg-brand ${place.caret}`} />
          <span className="relative flex items-start justify-between gap-3">
            <span className="text-sm font-medium">{title}</span>
            <button
              type="button"
              onClick={tour.close}
              aria-label="Close guide"
              className="-mt-1 -mr-1.5 grid size-6 shrink-0 place-items-center rounded-full text-on-fill/70 transition hover:bg-on-fill/15 hover:text-on-fill focus-ring"
            >
              <CloseIcon className="size-3.5" />
            </button>
          </span>
          <span className="relative mt-1 block text-sm leading-relaxed text-on-fill/85">{text}</span>
          <span className="relative mt-3 flex items-center justify-between">
            <span className="font-mono text-xs text-on-fill/70">
              {step + 1} / {tour.total}
            </span>
            <button
              type="button"
              onClick={tour.next}
              className="h-7 rounded-full bg-on-fill px-3.5 text-sm font-medium text-brand transition hover:bg-on-fill/90 focus-ring"
            >
              {step + 1 === tour.total ? "Got it" : "Next"}
            </button>
          </span>
        </span>
      )}
    </span>
  );
}
