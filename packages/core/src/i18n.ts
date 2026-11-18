/**
 * 界面语言: 英文 / 中文. 文案在 locales/ (en 是基准, zh 必须有同样的键, 少一个 TypeScript 就报错),
 * 网页和手机 App 共用这一份.
 *
 * 网页: 地址不变 (不做 /zh/... 这种路径), 用户的选择记在 cookie 里 (LOCALE_COOKIE).
 *   第一次来 (没有 cookie) 看浏览器的 Accept-Language: 首选中文就用中文, 否则英文 (pickLocale).
 *   服务端组件用 apps/web 的 lib/i18n-server.ts 的 getT(), 客户端组件用 locale-provider.tsx 的 useT().
 * 手机 App: 跟着手机的系统语言, 用户在 App 里改过就记在本机.
 */

export const LOCALES = ["en", "zh"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_COOKIE = "askfolio-locale";

/** <html lang> 的值 */
export const HTML_LANG: Record<Locale, string> = { en: "en", zh: "zh-CN" };

export function isLocale(value: string | undefined): value is Locale {
  return (LOCALES as readonly string[]).includes(value ?? "");
}

/** 用哪种语言: cookie 里选过的 → 浏览器首选 (Accept-Language 的第一个) 是中文就中文 → 英文 */
export function pickLocale(cookie: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(cookie)) return cookie;
  const first = acceptLanguage?.split(",")[0]?.trim().toLowerCase() ?? "";
  return first.startsWith("zh") ? "zh" : "en";
}
