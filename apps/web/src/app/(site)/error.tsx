"use client";

/**
 * 页面出错时显示 (Next.js 约定: error.tsx 必须是客户端组件). 接住页面和 Server Component 里没处理的异常;
 * 预期内的错误 (404, 表单校验失败) 在各自的地方处理, 不会走到这里.
 *
 * 线上 Next.js 不会把服务端异常的原文传到浏览器 (可能含内部细节), 只给一个 digest (错误编号),
 * 这里把它显示出来: 用户反馈时报这个编号, 就能在服务端日志和 Sentry 里找到对应的那次报错 (配了 Sentry 时, 见 lib/sentry.ts).
 * 开发环境额外显示错误原文, 方便排查.
 */

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { OopsArt } from "@/components/illustrations/scenes";
import { Alert } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { useT } from "@/components/layout/locale-provider";
import { routes } from "@/lib/routes";

const IS_DEV = process.env.NODE_ENV === "development";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const t = useT().errors;
  const [pending, startTransition] = useTransition();

  // 报给 Sentry (没开时什么都不做): 浏览器里渲染出错的原文在这里; 服务端的那次由 instrumentation.ts 报, 两边用 digest 对上
  useEffect(() => {
    console.error(error);
    Sentry.captureException(error);
  }, [error]);

  // 只调 reset() 只会重新渲染客户端部分; 出错的多半是 Server Component, 要先 refresh 让服务端重新取数
  function retry() {
    startTransition(() => {
      router.refresh();
      reset();
    });
  }

  return (
    <section className="mx-auto max-w-xl animate-rise pt-2 text-center md:pt-8">
      <OopsArt className="mx-auto mb-6 w-56" />
      <PageHeader
        centered
        eyebrow={t.page.eyebrow}
        title={t.page.title}
        description={t.page.description}
      />
      {error.digest && <p className="mt-3 font-mono text-xs text-graphite">{t.page.errorId(error.digest)}</p>}
      {IS_DEV && (
        <Alert title={t.page.details} className="mt-6 text-left">
          <p className="font-mono text-xs break-all">{error.message}</p>
        </Alert>
      )}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={retry} disabled={pending}>
          {pending ? t.page.retrying : t.page.retry}
        </Button>
        <Link href={routes.home} className={buttonClasses("secondary")}>
          {t.backHome}
        </Link>
      </div>
    </section>
  );
}
