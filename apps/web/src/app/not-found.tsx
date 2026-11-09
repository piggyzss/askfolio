/**
 * 404 页: 地址不存在, 或者页面里调用了 notFound() (知识库 / 文档不存在, 不是你的).
 * 后端对 "不存在" 和 "没权限" 都返回 404, 所以这里的文案也不区分这两种情况.
 */

import Link from "next/link";
import { LostArt } from "@/components/illustrations/scenes";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { routes } from "@/lib/routes";

export default function NotFound() {
  return (
    <section className="mx-auto max-w-xl animate-rise pt-2 text-center md:pt-8">
      <LostArt className="mx-auto mb-6 w-56" />
      <PageHeader
        centered
        eyebrow="404"
        title="Page not found"
        description="This page doesn't exist, or you don't have access to it."
      />
      <Link href={routes.home} className={`mt-8 ${buttonClasses("primary")}`}>
        Back to home
      </Link>
    </section>
  );
}
