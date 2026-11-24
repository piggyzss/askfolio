// /privacy: 公开页面, 不用登录 (App Store Connect 里填的就是这个网址)

import type { Metadata } from "next";
import { LegalDocument } from "@/features/legal/components/legal-document";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getT()).legal.privacy.title} · Askfolio` };
}

export default async function Page() {
  const t = (await getT()).legal.privacy;
  return <LegalDocument title={t.title} intro={t.intro} sections={t.sections} />;
}
