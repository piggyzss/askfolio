/**
 * 桌面 App (apps/desktop) 窗口里的外壳, 代替网页的 SiteChrome (顶栏 + 内容 + 页脚).
 * 网页是 "一页一页往下读", 桌面 App 是 "一个常开的工具": 左边常驻知识库列表, 右边是工作区 (设计见 docs/ideas/platform/multi-platform.md).
 *
 *   ┌─●●● askfolio. ───────────────── 语言 主题 设置 │ (头像) 名字 [退出] ┐  紫色顶栏: 横贯整个窗口, 能拖动窗口
 *   │ 侧栏 (知识库列表)  │ 工作区 (白底, 自己滚动)                            │  Mac 的红绿灯落在顶栏左边
 *   └────────────────────┴───────────────────────────────────────────────────┘
 *
 * 这里只有通用的框; 侧栏里的知识库列表由调用方传进来 (app/(site)/layout.tsx 组合, components 不依赖具体功能).
 * 没登录时没有侧栏, 顶栏右边也没有账号.
 * --header-h: 网页里吸顶的东西 (文档搜索框) 按网页顶栏的高度往下让; 桌面里工作区自己滚动, 不用让.
 */

import { getFeatures } from "@/lib/features";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { iconButtonClasses } from "@/components/ui/icon-button";
import { SettingsIcon, SignOutIcon } from "@/components/ui/icons";
import { Tooltip } from "@/components/ui/tooltip";
import { signOutAction } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import type { DesktopPlatform } from "@/lib/desktop-server";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { LocaleToggle } from "./locale-toggle";
import { StarsChip } from "./stars-chip";
import { ThemeToggle } from "./theme-toggle";
import { userDisplayName } from "./user-name";
import { Wordmark } from "./wordmark";

// 能拖动窗口的区域 / 不能拖的 (按钮, 链接: 否则点不了)
const DRAG = "[-webkit-app-region:drag]";
const NO_DRAG = "[-webkit-app-region:no-drag]";

export async function DesktopChrome({
  platform,
  sidebar,
  children,
}: {
  platform: DesktopPlatform;
  /** 侧栏 (知识库列表); 没有就不显示侧栏 */
  sidebar?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [user, features] = await Promise.all([getCurrentUser(), getFeatures()]);
  const t = (await getT()).common.header;
  const name = user ? userDisplayName(user, t) : "";

  return (
    <div className="flex h-dvh flex-col overflow-hidden [--header-h:0px]">
      {/* Mac: 系统标题栏藏起来了, 红绿灯在这条紫色顶栏的左边 (留出位置); Windows / Linux 用系统标题栏 */}
      <header className={`flex h-12 shrink-0 items-center gap-3 bg-titlebar pr-3 text-on-titlebar ${DRAG} ${platform === "mac" ? "pl-[84px]" : "pl-4"}`}>
        <span className={NO_DRAG}>
          <Wordmark inverse />
        </span>
        <div className="flex-1" />
        <div className={`flex items-center gap-0.5 ${NO_DRAG}`}>
          {/* 星星快用完时的小胶囊 (暖白底在紫色顶栏上也看得清; 平时不显示) */}
          {user && features.stars && (
            <span className="mr-2 flex">
              <StarsChip />
            </span>
          )}
          {features.locale_switch && <LocaleToggle tone="inverse" />}
          <ThemeToggle tone="inverse" />
          {user && (
            <>
              <Tooltip content={t.settings} placement="bottom-end">
                <Link href={routes.settings} aria-label={t.settings} className={iconButtonClasses("inverse")}>
                  <SettingsIcon />
                </Link>
              </Tooltip>
              <span aria-hidden="true" className="mx-2 h-5 w-px bg-on-titlebar/25" />
              <Avatar src={user.image} />
              <span className="mr-1 ml-2 max-w-40 truncate text-sm">{name}</span>
              {/* 退出也是一个图标 (和左边几个一样), 悬停提示: 顶栏右边只有名字一段文字, 不会两段字对不齐 */}
              <form action={signOutAction} className="flex">
                <Tooltip content={t.signOut} placement="bottom-end">
                  <button type="submit" aria-label={t.signOut} className={iconButtonClasses("inverse")}>
                    <SignOutIcon />
                  </button>
                </Tooltip>
              </form>
            </>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {sidebar && user && <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-canvas">{sidebar}</aside>}
        {/* 工作区白底, 自己滚动; data-scroll-root: 换标签时滚回顶部滚的是它 (kb-nav.tsx) */}
        <main data-scroll-root className="min-w-0 flex-1 overflow-x-clip overflow-y-auto bg-surface">
          <div className="mx-auto w-full max-w-5xl px-8 pt-7 pb-12">{children}</div>
        </main>
      </div>
    </div>
  );
}
