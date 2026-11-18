"use client";

/**
 * 主人的知识库工作区: 标签栏 + 下面一块白色卡片, 三个标签的内容都在卡片里.
 *
 * 三块内容 (服务端渲染好传进来) 一直挂着, 不是当前标签时只是隐藏 (hidden):
 *   - 切走再切回来, 正在看的回答, 答到一半的一轮都还在; 回答还在生成时切走也不会中断
 *   - 换标签只改地址 (history.replaceState, 见 components/layout/kb-nav.tsx), 不回服务器, 是即时的
 * 当前标签以地址里的 ?tab= 为准 (换标签后 Next.js 同步给 useSearchParams); 地址里没有时用服务端按 cookie 定的那个.
 * 每一块外面包一层 TabActive: 面板里的组件据此知道自己是不是正被看着 (隐藏时不打字, 不跟着滚, 不量输入框).
 * 从隐藏变成显示时 CSS 动画会重新播, 所以三块都有同样的淡入.
 */

import { useSearchParams } from "next/navigation";
import { KbNavProvider, TabActive } from "@/components/layout/kb-nav";
import { panelClasses } from "@/components/ui/card";
import { KB_TABS, type KbTab, resolveKbTab } from "@/lib/kb-tab";
import { KbTabs } from "./kb-tabs";

export function KbWorkspace({
  kbId,
  initialTab,
  indexing,
  panels,
}: {
  kbId: string;
  /** 服务端定的标签 (地址里的 ?tab= → 上次停在的标签 → 空知识库 Documents, 否则 Ask) */
  initialTab: KbTab;
  /** 有文档在后台处理: Documents 标签旁边一个跳动的小点 */
  indexing: boolean;
  panels: Record<KbTab, React.ReactNode>;
}) {
  const tab = resolveKbTab(useSearchParams().get("tab") ?? undefined, initialTab, false);

  return (
    <KbNavProvider>
      <div className="mt-7">
        <KbTabs kbId={kbId} current={tab} indexing={indexing} />
      </div>
      {/* 宽屏最少撑到接近一屏高: 换标签时页面高度不跳来跳去 */}
      {/* data-desktop-flat: 桌面 App 里工作区本身就是白底, 这张卡片去掉边框和阴影 (不然框里套框), 见 globals.css */}
      <div data-desktop-flat className={`${panelClasses} mt-6 flex flex-col lg:min-h-[max(32rem,calc(100dvh_-_18rem))]`}>
        {KB_TABS.map((id) => (
          <div key={id} className={id === tab ? "flex flex-1 flex-col animate-tab-in" : "hidden"}>
            <TabActive active={id === tab}>{panels[id]}</TabActive>
          </div>
        ))}
      </div>
    </KbNavProvider>
  );
}
