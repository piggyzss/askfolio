/**
 * Next.js 服务端启动时调一次 register (Node 和 Edge 各一次): 在这里开 Sentry (配置见 lib/sentry.ts).
 * onRequestError: Server Component、Route Handler、Server Action 里没接住的异常, Next 交给它报上去.
 */

import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry";

export function register() {
  Sentry.init(sentryOptions);
}

export const onRequestError = Sentry.captureRequestError;
