import Link from "next/link";
import { signOutAction } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { iconButtonClasses } from "@/components/ui/icon-button";
import { SettingsIcon } from "@/components/ui/icons";
import { ThemeToggle } from "./theme-toggle";
import { Wordmark } from "./wordmark";
import { routes } from "@/lib/routes";

const TEXT_LINK = "rounded-full text-sm text-graphite transition hover:text-ink focus-ring";

// 顶栏要显示当前用户: 它是 Server Component, 直接在服务端取会话
export async function SiteHeader() {
  const user = await getCurrentUser();

  return (
    // sticky: 页面往下滚时顶栏一直在; z-40 盖住页面里的浮层 (引导气泡是 z-30), 弹窗在浏览器顶层, 不受影响
    <header className="sticky top-0 z-40 border-b border-line bg-canvas">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-6 md:h-16 md:px-10">
        <Wordmark />
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <ThemeToggle />
            {/* 设置是按用户存的, 没登录不显示 */}
            {user && (
              <Link href={routes.settings} aria-label="Settings" title="Settings" className={iconButtonClasses()}>
                <SettingsIcon />
              </Link>
            )}
          </div>
          {user ? (
            <>
              {user.image ? (
                // 头像来自 GitHub / Google 的 CDN; 用普通 img, 不用为几个外部域名配置 next/image
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.image} alt="" className="size-7 rounded-full border border-line" />
              ) : (
                <span className="grid size-7 place-items-center rounded-full border border-line bg-surface text-xs font-medium text-ink uppercase">
                  {(user.name ?? user.email ?? "?").slice(0, 1)}
                </span>
              )}
              <span className="hidden max-w-40 truncate text-sm text-ink sm:inline">{user.name ?? user.email}</span>
              <form action={signOutAction}>
                <button type="submit" className={TEXT_LINK}>
                  Sign out
                </button>
              </form>
            </>
          ) : (
            // 未登录的入口: 首页不强制登录, 想登录时从这里进
            <Link href={routes.login()} className={TEXT_LINK}>
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
