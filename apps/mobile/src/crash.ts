/**
 * 崩溃上报 (Sentry, 和后端同一家; 后端的在 services/api/app/main.py).
 *
 * 只在正式包里、而且配了 EXPO_PUBLIC_SENTRY_DSN 时才开: 开发时崩了自己看得到, 不往外发.
 * 发出去的只有崩溃 / 未处理的错误和用户 id, 不带名字、手机号、IP (sendDefaultPii: false);
 * 隐私政策里写了「错误报告发给 Sentry」.
 * 打包时上传源码映射 (崩溃堆栈对应回源码) 要 Sentry 的密钥, 还没配: eas.json 里先关掉了自动上传,
 * 打开的步骤见 docs/ideas/platform/release.md.
 */

import * as Sentry from "@sentry/react-native";

const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;
const enabled = !__DEV__ && !!DSN;

if (enabled) {
  Sentry.init({
    dsn: DSN,
    sendDefaultPii: false,
    tracesSampleRate: 0, // 只要崩溃和错误, 不做性能追踪
  });
}

/** 根组件包一层: 渲染时崩了也能报上去 (没开时原样返回) */
export function withCrashReporting(Root: () => React.ReactNode): () => React.ReactNode {
  return enabled ? (Sentry.wrap(Root as React.ComponentType<Record<string, unknown>>) as () => React.ReactNode) : Root;
}

/** 登录 / 退出时调: 报上去的错误带上是哪个用户 (只有 id) */
export function setCrashUser(id: string | null): void {
  if (enabled) Sentry.setUser(id ? { id } : null);
}
