import Link from "next/link";
import { signOutAction } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { Wordmark } from "./wordmark";
import { routes } from "@/lib/routes";

// 顶栏要显示当前用户：它是 Server Component，直接在服务端取会话
export async function SiteHeader() {
  const user = await getCurrentUser();

  // 通栏底边框；实色底，首页的背景纹理不会从字标底下穿过
  return (
    <header className="border-b border-line bg-canvas">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-6 md:px-10">
        <Wordmark />
        {user ? (
          <div className="flex items-center gap-3">
            {user.image ? (
              // 头像来自 GitHub / Google 的 CDN；用普通 img，不用为几个外部域名配置 next/image
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.image} alt="" className="size-7 rounded-full border border-line" />
            ) : (
              <span className="grid size-7 place-items-center rounded-full border border-line bg-surface text-xs font-medium text-ink uppercase">
                {(user.name ?? user.email ?? "?").slice(0, 1)}
              </span>
            )}
            <span className="hidden max-w-40 truncate text-sm text-ink sm:inline">{user.name ?? user.email}</span>
            <form action={signOutAction}>
              <button type="submit" className="text-sm text-graphite transition hover:text-ink">
                Sign out
              </button>
            </form>
          </div>
        ) : (
          // 未登录的入口：纯文字链接，和右侧的 Sign out 同一种样式；首页不强制登录，想登录时从这里进
          <Link
            href={routes.login()}
            className="rounded-md text-sm text-graphite transition hover:text-ink focus-ring"
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
