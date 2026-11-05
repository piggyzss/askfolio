/**
 * GitHub / Google 两个登录按钮。登录页和「创建知识库时弹出的登录弹窗」共用。
 * 没有 hooks、没有 "use client"：服务端组件和客户端组件里都能直接渲染。
 */

import { signInAction } from "@/lib/auth/actions";

export function SignInButtons({ redirectTo }: { redirectTo: string }) {
  return (
    <div className="flex flex-col gap-3">
      <form action={signInAction.bind(null, "github", redirectTo)}>
        <ProviderButton label="Continue with GitHub" icon={<GitHubMark />} />
      </form>
      <form action={signInAction.bind(null, "google", redirectTo)}>
        <ProviderButton label="Continue with Google" icon={<GoogleMark />} />
      </form>
    </div>
  );
}

// 登录按钮比普通次按钮高一档（h-11）：这一页只有这两个操作，值得更好点
function ProviderButton({ label, icon }: { label: string; icon: React.ReactNode }) {
  return (
    <button
      type="submit"
      className="flex h-11 w-full items-center justify-center gap-3 rounded-md border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition hover:bg-canvas focus-ring"
    >
      {icon}
      {label}
    </button>
  );
}

// 第三方登录按钮按各平台的品牌规范使用官方标志 —— UI 规范里唯一允许出现品牌色值的地方
function GitHubMark() {
  return (
    <svg className="size-[18px] text-ink" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12.02c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-1.97c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.53 11.53 0 0 0 23.5 12.02C23.5 5.65 18.35.5 12 .5z" />
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg className="size-[18px]" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4.01-3.1z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.1C6.22 6.88 8.87 4.77 12 4.77z" />
    </svg>
  );
}
