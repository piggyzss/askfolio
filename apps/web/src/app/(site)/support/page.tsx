// /support: 帮助与支持, 公开页面 (App Store Connect 的「支持网址」). 几个常见问题 + 联系邮箱

import type { Metadata } from "next";
import { LegalDocument } from "@/features/legal/components/legal-document";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getT()).legal.support.title} · Askfolio` };
}

export default async function Page() {
  const t = (await getT()).legal.support;
  const sections = t.questions.map(({ q, a }) => ({ title: q, body: [a] }));
  return <LegalDocument title={t.title} intro={t.intro} sections={sections} showUpdated={false} />;
}
