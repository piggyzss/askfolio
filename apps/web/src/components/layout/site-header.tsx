import { docsSiteOpen, getFeatures } from "@/lib/features";
import Link from "next/link";
import { signOutAction } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { Avatar } from "@/components/ui/avatar";
import { iconButtonClasses } from "@/components/ui/icon-button";
import { DocsIcon, SettingsIcon } from "@/components/ui/icons";
import { Tooltip } from "@/components/ui/tooltip";
import { getT } from "@/lib/i18n-server";
import { LocaleToggle } from "./locale-toggle";
import { StarsChip } from "./stars-chip";
import { ThemeToggle } from "./theme-toggle";
import { userDisplayName } from "./user-name";
import { Wordmark } from "./wordmark";
import { routes } from "@/lib/routes";

const TEXT_LINK = "rounded-full text-sm text-graphite transition hover:text-ink focus-ring";

// 顶栏要显示当前用户: 它是 Server Component, 直接在服务端取会话
export async function SiteHeader({ search }: { search?: React.ReactNode }) {
  const [user, features] = await Promise.all([getCurrentUser(), getFeatures()]);
  const t = (await getT()).common.header;
  // 手机号登录的用户没有名字和邮箱: 显示 "用户 8000" (尾号)
  const displayName = user ? userDisplayName(user, t) : "";

  return (
    // sticky: 页面往下滚时顶栏一直在; z-40 盖住页面里的浮层 (提示气泡, 吸顶的搜索框都在 z-30 以下), 弹窗在浏览器顶层, 不受影响
    <header className="sticky top-0 z-40 border-b border-line bg-canvas">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-6 md:h-16 md:px-10">
        <Wordmark />
        <div className="flex items-center gap-3">
          {/* 顶栏搜索 (知识库、文档标题、使用说明): 登录了才有前两样; 没登录、文档站也关着时没东西可搜, 不显示 */}
          {(user || docsSiteOpen(features)) && search}
          {/* 星星快用完时的小胶囊 (平时不显示) */}
          {user && features.stars && <StarsChip />}
          <div className="flex items-center gap-1">
            {/* 文档站: 登录没登录都显示 (跟着 MCP 一起上线, 见 lib/features.ts 的 docsSiteOpen) */}
            {docsSiteOpen(features) && (
              <Tooltip content={t.docs} placement="bottom-end">
                <Link href={routes.docs} aria-label={t.docs} className={iconButtonClasses()}>
                  <DocsIcon />
                </Link>
              </Tooltip>
            )}
            {features.locale_switch && <LocaleToggle />}
            <ThemeToggle />
            {/* 设置是按用户存的, 没登录不显示 */}
            {user && (
              // 提示和其他图标按钮一样用黑底的 Tooltip (不用 title 的灰色小框)
              <Tooltip content={t.settings} placement="bottom-end">
                <Link href={routes.settings} aria-label={t.settings} className={iconButtonClasses()}>
                  <SettingsIcon />
                </Link>
              </Tooltip>
            )}
          </div>
          {user ? (
            <>
              {/* 头像图片加载失败 (访问不到 GitHub / Google 的 CDN) 时换成首字母, 见 avatar.tsx */}
              <Avatar src={user.image} />
              <span className="hidden max-w-40 truncate text-sm text-ink sm:inline">{displayName}</span>
              <form action={signOutAction}>
                <button type="submit" className={TEXT_LINK}>
                  {t.signOut}
                </button>
              </form>
            </>
          ) : (
            // 未登录的入口: 首页不强制登录, 想登录时从这里进
            <Link href={routes.login()} className={TEXT_LINK}>
              {t.signIn}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
