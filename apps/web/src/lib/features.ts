/**
 * 界面上哪些功能开着: 以后端为准 (GET /app/config 的 features, 2026-11-28 起所有界面开关都在后端,
 * 网页和手机 App 读同一份). 改开关只改后端的环境变量, 不用重新部署网页.
 * 以前是这里的 NEXT_PUBLIC_FEATURE_* (构建时写死进代码, 改一次要重新部署, 还和后端、App 的开关各管各的).
 *
 * 服务端组件里: await getFeatures(); 客户端组件里: useFeatures() (components/layout/features-provider.tsx,
 * 根布局取一次传下去). 每个服务端实例最多每 60 秒问一次后端.
 * 问不到 (后端挂了) 时全部当成关着: 那时整个网站本来也用不了, 不能反过来把没上线的功能露出来.
 */

import "server-only";
import { cache } from "react";
import type { components } from "@askfolio/core/api";

export type Features = components["schemas"]["Features"];

const API_URL = process.env.ASKFOLIO_API_URL ?? "http://localhost:8000";

const ALL_OFF: Features = {
  photo_upload: false,
  phone_sign_in: false,
  share_links: false,
  locale_switch: false,
  follow_up_switch: false,
  more_ways: false,
  mcp: false,
  public_libraries: false,
  upgrade_offer: false,
  milestones: false,
  stars: false,
};

// cache: 同一次请求里多处调用只问一次; revalidate: 跨请求最多 60 秒问一次
export const getFeatures = cache(async (): Promise<Features> => {
  try {
    const r = await fetch(`${API_URL}/app/config`, { next: { revalidate: 60 } });
    if (!r.ok) return ALL_OFF;
    const body = (await r.json()) as { data?: Partial<components["schemas"]["AppConfig"]> };
    // 旧版后端还没有 features (先部署网页、后部署后端的那几分钟): 也当成全部关着
    return body.data?.features ?? ALL_OFF;
  } catch {
    return ALL_OFF;
  }
});

/**
 * 文档站整个开不开: 跟着 MCP 一起上线 (2026-12-02 作者定: 现在文档主要是 MCP 的配置指南, MCP 关着时只剩一页介绍, 太空).
 * 关着时顶栏图标、页脚链接、sitemap 都不出现, /docs 下面全是 404. 以后有了不靠 MCP 的内容, 改这一处
 */
export function docsSiteOpen(features: Features): boolean {
  return features.mcp;
}
