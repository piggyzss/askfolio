/** 普通页面 (首页, 知识库, 登录, 设置): 套上站点的外壳 (顶栏 + 内容区 + 页脚). */

import { SiteChrome } from "@/components/layout/site-chrome";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteChrome>{children}</SiteChrome>;
}
