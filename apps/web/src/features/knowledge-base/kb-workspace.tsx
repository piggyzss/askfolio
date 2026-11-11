"use client";

/**
 * 主人看自己的知识库: 一整块白色卡片, 左边文档侧栏, 右边问答 (空知识库也一样, 只是侧栏里是拖放区).
 * 只管摆放, 内容由页面传进来:
 *   documents  文档侧栏的内容 (features/documents/documents-panel.tsx)
 *   ask        问答 (features/ask/ask-panel.tsx, 自己不画卡片外框); 宽屏上要给它 lg:min-h-[max(32rem,calc(100dvh_-_18rem))]
 * (feature 之间不互相导入, 所以由页面把它们组装起来; 侧栏开关 SidebarToggle 也由页面放进问答的标题栏)
 *
 * 一整块卡片: 页面容器只有 1024px, 两块卡片并排显得局促; 合成一块, 两边的标题栏连成一条线, 像一个完整的工作台.
 * 头部是一条带光晕的标题带 (aura-band, 见 globals.css): 标题栏都不画底色, 光晕从后面透出来; 问答 Thinking 时光晕流动.
 * 下面的横线撑满整张卡片; 侧栏和问答之间的竖线从横线下面才开始 (画在问答那一栏的 before 上), 横竖不交成十字.
 * 卡片不能 overflow-hidden: 会裁掉向外伸的引导气泡. 子元素都不画底色, 圆角处不用裁.
 *
 * 宽屏: 侧栏和卡片一样高 (两栏 stretch; 侧栏内容绝对定位, 不撑高侧栏, 高度由问答那一栏决定):
 *   回答变长, 侧栏跟着变高; 文档多到放不下时在侧栏里滚动.
 *   侧栏可以收起 (开关固定在问答标题 Ask 的左边, 也可以按 ⌘B / Ctrl+B), 收起后整个消失, 问答占满宽度.
 *   状态 (收起 / 展开, cookie, 动画, 快捷键) 在 use-sidebar-state.ts.
 *   动画是 "推开": 侧栏宽度 300ms 过渡, 问答跟着被推开 / 拉回. 侧栏内容固定 19rem 宽并贴着侧栏右边,
 *   所以宽度变化时它整块往左滑出 / 从左滑进, 不会被挤压换行. 只在收起和动画期间裁掉侧栏外面的部分.
 * 窄屏: 没有侧栏, 文档收进问答标题栏右边的 "Documents" 按钮, 点开是抽屉.
 *   例外: 还没有文档时, 窄屏也把侧栏放在问答上面 - 上传是第一件要做的事, 不能藏在按钮里.
 */

import { createContext, use, useSyncExternalStore } from "react";
import { panelClasses } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { SidebarIcon } from "@/components/ui/icons";
import { Kbd, Tooltip } from "@/components/ui/tooltip";
import { TourStep } from "@/components/ui/tour";
import { useSidebarState } from "./use-sidebar-state";


// 侧栏开关 (SidebarToggle, 在问答的标题栏里, 由页面渲染) 通过它拿到 "现在是不是收起的" 和 "收起 / 展开"
type Sidebar = { empty: boolean; folded: boolean; indexing: boolean; toggle: (collapse: boolean) => void };
const SidebarContext = createContext<Sidebar | null>(null);

export function KbWorkspace({
  empty,
  indexing,
  initialCollapsed,
  documents,
  ask,
}: {
  /** 还没有文档 */
  empty: boolean;
  /** 有文档在处理: 侧栏收起时, 开关图标右上角一个跳动的小点 */
  indexing: boolean;
  /** cookie 里记的上次状态 */
  initialCollapsed: boolean;
  documents: React.ReactNode;
  ask: React.ReactNode;
}) {
  const { folded, moving, toggle } = useSidebarState(initialCollapsed, empty);

  return (
    <SidebarContext value={{ empty, folded, indexing, toggle }}>
    {/* group/card: 标题带的流光要看问答是不是在 Thinking (问答根元素上的 data-thinking, 用 :has 找, 不用把状态传上来) */}
    <div className={`${panelClasses} group/card relative mt-6 flex flex-col lg:flex-row`}>
      {/* 标题带后面的光晕: 只铺标题栏那一条 (h-13), 自己裁掉多余的部分 (卡片本身不能 overflow-hidden, 见上) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-13 overflow-hidden rounded-t-2xl">
        {/* 光晕层比标题带大一圈 (上下 -inset-y-6; 左右多出 12%): 模糊后变透明的边缘留在外面被裁掉,
            Thinking 时里面的几团颜色各自移动, 交错融合 (aura-flow, 见 globals.css). 颜色不变, 只是流动起来 */}
        <div className="absolute -inset-y-6 -right-[12%] -left-[12%] aura-band group-has-[[data-thinking]]/card:animate-aura-flow" />
      </div>
      {/* relative z-10: 引导气泡向右伸到问答上, 要压在它上面.
          rounded-l-[15px] (卡片 16px 圆角减去 1px 边框): 收起和动画期间侧栏要裁掉滑出去的内容 (overflow-hidden),
          裁的边界得是圆的 - 不然内容的直角部分滑到卡片左上角时, 圆角会在直角和圆角之间来回跳 */}
      <aside
        className={`${empty ? "flex" : "hidden lg:flex"} ${folded || moving ? "lg:overflow-hidden" : ""} ${
          folded ? "lg:w-0" : "lg:w-[19rem]"
        } relative z-10 shrink-0 flex-col border-b border-line lg:rounded-l-[15px] lg:border-b-0 lg:transition-[width] lg:duration-300 lg:ease-out`}
      >
        {/* 侧栏内容贴着右边, 固定宽度: 侧栏变窄时整块往左滑出去. invisible 在过渡结束时才生效 (收起),
            开始时就撤掉 (展开) - 收起后不能被 Tab 到. 内容不卸载: 搜索词, 滚动位置都还在.
            没有白底: 标题栏后面的光晕要透出来 */}
        <div
          className={`flex min-h-0 flex-1 flex-col lg:absolute lg:inset-y-0 lg:right-0 lg:w-[19rem] lg:rounded-l-[15px] lg:transition-[visibility] lg:duration-300 ${
            folded ? "lg:invisible" : "lg:visible"
          }`}
        >
          {documents}
        </div>
      </aside>
      {/* relative: 光晕层是绝对定位的, 不抬起来的话它会画在问答的标题上面.
          侧栏和问答之间的竖线画在问答这一侧 (before, 从标题带下面开始), 贯穿到卡片底部 */}
      <div
        className={`relative min-w-0 lg:flex-1 ${
          folded ? "" : "lg:before:absolute lg:before:top-13 lg:before:bottom-0 lg:before:left-0 lg:before:w-px lg:before:bg-line"
        }`}
      >
        <TourStep
          step={2}
          side="top"
          title="Then ask away"
          text="Once a document is ready, ask anything about this knowledge base here."
        >
          {ask}
        </TourStep>
      </div>
    </div>
    </SidebarContext>
  );
}

/**
 * 收起 / 展开的快捷键提示: Mac 写 ⌘B, 其他系统写 Ctrl B.
 * 系统只能在浏览器里知道: 服务端渲染时 (getServerSnapshot) 先不显示, 浏览器里再补上, 不会出现服务端和浏览器渲染不一致的报错
 */
const noSubscribe = () => () => {};
function ShortcutHint() {
  const mac = useSyncExternalStore(
    noSubscribe,
    () => /Mac|iPhone|iPad/.test(navigator.userAgent),
    () => null,
  );
  if (mac === null) return null;
  return <Kbd>{mac ? "⌘B" : "Ctrl B"}</Kbd>;
}

/**
 * 文档侧栏的开关: 只有这一个, 永远在问答标题 Ask 的左边 - 点它收起, 再点展开.
 * 侧栏展开时它在两块的交界处, 收起后在卡片最左边, 始终紧挨着 Ask, 位置不跳 (ChatGPT, Claude 的侧栏开关也是这样).
 * 只在宽屏有 (窄屏没有侧栏, 文档在标题栏右边的 Documents 抽屉里); 空知识库不能收起, 也不显示.
 * 收起时有文档在处理: 图标右上角一个跳动的小点.
 */
export function SidebarToggle() {
  const sidebar = use(SidebarContext);
  if (!sidebar || sidebar.empty) return null;
  const label = sidebar.folded ? "Show documents" : "Hide documents";
  return (
    // hidden 放在外层: IconButton 自带 grid, 和 hidden 写在同一个元素上会互相打架.
    // -ml-1.5: 图标本身对齐标题栏的左边距, 按钮的圆形底留在外面
    <span className="relative -ml-1.5 hidden lg:block">
      {/* 气泡和 ChatGPT 的侧栏开关一样: 说明 + 快捷键. tip={false}: IconButton 自带的提示只有说明, 这里用自己的 */}
      <Tooltip
        content={
          <>
            {label}
            <ShortcutHint />
          </>
        }
      >
        {(id) => (
          <IconButton
            label={label}
            tip={false}
            aria-describedby={id}
            aria-expanded={!sidebar.folded}
            aria-keyshortcuts="Meta+B Control+B"
            onClick={() => sidebar.toggle(!sidebar.folded)}
          >
            <SidebarIcon />
          </IconButton>
        )}
      </Tooltip>
      {sidebar.folded && sidebar.indexing && (
        <span className="pointer-events-none absolute top-1 right-1 size-2 animate-pulse rounded-full border-2 border-surface bg-brand" />
      )}
    </span>
  );
}
