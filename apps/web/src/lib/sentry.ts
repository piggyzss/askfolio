/**
 * 网页的错误上报 (Sentry, 和后端、手机 App 同一家). 浏览器、Node 服务端、Edge (middleware) 三处都用这一份配置:
 * 浏览器在 src/instrumentation-client.ts 里开, 服务端在 src/instrumentation.ts 里开.
 *
 * 只在线上 (production) 而且配了 NEXT_PUBLIC_SENTRY_DSN 时才开: 开发时出错自己看得到, 不往外发.
 * DSN 不是密钥 (只能往这个项目里写错误, 不能读), 所以可以用 NEXT_PUBLIC_ 放进浏览器的代码里.
 * 只发错误, 不带名字、邮箱、IP (sendDefaultPii: false), 不做性能追踪 (tracesSampleRate: 0), 和手机 App 一样.
 * 没有包 withSentryConfig (它会改打包配置、上传源码映射, 要 Sentry 的密钥): 堆栈是压缩后的代码, 先够用.
 */

const DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

export const sentryEnabled = process.env.NODE_ENV === "production" && !!DSN;

export const sentryOptions = {
  dsn: DSN,
  enabled: sentryEnabled,
  sendDefaultPii: false,
  tracesSampleRate: 0,
  // Vercel 自动带的环境名 (production / preview): 预览部署的错误和正式的分开看
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.VERCEL_ENV ?? "production",
};
