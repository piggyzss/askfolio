/**
 * 分享链接 /share/{token}: 登录的人打开就加入成读者, 然后跳到那个知识库 (docs/ideas/account/share-link.md).
 * 没登录: middleware 先带去登录页, 登录完 (callbackUrl) 回到这里再加入.
 * 链接不对、主人已经停止分享: 说一句, 给一个回首页的按钮.
 */

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { OopsArt } from "@/components/illustrations/scenes";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { joinShare } from "@/lib/api/client";
import { getFeatures } from "@/lib/features";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";
import { isApiError } from "@askfolio/core/api";

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  // 分享链接先关掉了 (lib/features.ts): 旧链接打开是 404
  if (!(await getFeatures()).share_links) notFound();
  const { token } = await params;
  let kbId: string | null = null;
  try {
    kbId = (await joinShare(token)).id;
  } catch (e) {
    if (!isApiError(e)) throw e;
  }
  if (kbId) redirect(routes.knowledgeBase(kbId));

  const t = (await getT()).kb.share;
  return (
    <section className="mx-auto max-w-md animate-rise pt-8 text-center">
      <OopsArt className="mx-auto mb-6 w-44" />
      <PageHeader title={t.invalidTitle} description={t.invalidBody} />
      <Link href={routes.home} className={buttonClasses("primary", "md", "mt-8")}>
        {t.home}
      </Link>
    </section>
  );
}
