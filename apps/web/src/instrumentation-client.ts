/**
 * 浏览器里最先跑的代码 (Next.js 约定的文件名): 在这里开 Sentry (配置见 lib/sentry.ts).
 * 浏览器里没接住的异常、Promise 失败会自动报上去; 页面级的错误由 app/(site)/error.tsx 报.
 */

import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry";

Sentry.init(sentryOptions);

// 切页面时告诉 Sentry: 报上去的错误能看到是在哪个页面发生的
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
