/**
 * 落地页和页脚用的「营销」配置：App Store 链接、价格、社交媒体链接。改一处，全站跟着变。
 * 操作步骤见 docs/release/marketing.md（追踪链接）和 docs/release/pricing.md（价格）。
 *
 * NEXT_PUBLIC_ 开头的变量在构建时写进代码：在 Vercel 的环境变量里改完要重新部署。
 */

/**
 * App Store 下载链接（带追踪参数 ct=website，见 marketing.md 第一节）。
 * 没设时（还没上架）下载按钮显示「Coming soon to the App Store」，不能点。
 */
export const APP_STORE_URL = process.env.NEXT_PUBLIC_APP_STORE_URL || null;

/** 价格：首发价和原价（美元，和 App Store Connect 的价格表一致） */
export const PRICE = { launch: "$0.99", regular: "$2.99" };

/**
 * 首发价到哪天为止（ISO 日期，比如 2027-01-15，= 价格表里涨价那一天）。
 * 不设：一直显示首发价（还没上架时就是这样）；过了这一天：自动只显示原价，不用记着回来改。
 */
const LAUNCH_PRICE_UNTIL = process.env.NEXT_PUBLIC_LAUNCH_PRICE_UNTIL;

export function launchPriceActive(now: number = Date.now()): boolean {
  if (!LAUNCH_PRICE_UNTIL) return true;
  const until = Date.parse(LAUNCH_PRICE_UNTIL);
  return Number.isNaN(until) || now < until;
}

export type SocialId = "tiktok" | "instagram" | "youtube" | "x" | "linkedin";

/**
 * 社交媒体主页链接：填了的才在页脚显示（作者注册好一个填一个，顺序就是显示顺序）。
 * 链接里可以带 utm 参数；名字（给屏幕阅读器和悬停提示）在组件里。
 */
const SOCIAL: Record<SocialId, string> = {
  tiktok: "",
  instagram: "",
  youtube: "",
  x: "",
  linkedin: "",
};

export const SOCIAL_LINKS = (Object.entries(SOCIAL) as [SocialId, string][])
  .filter(([, url]) => url)
  .map(([id, url]) => ({ id, url }));
