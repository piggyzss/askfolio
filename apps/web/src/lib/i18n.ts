/**
 * 界面语言: 英文 / 中文. 地址不变 (不做 /zh/... 这种路径), 用户的选择记在 cookie 里.
 *
 * 第一次来 (没有 cookie) 看浏览器的 Accept-Language: 首选中文就用中文, 否则英文.
 * 顶栏的切换按钮写 cookie 再 router.refresh(): 服务端按新语言重新渲染, 客户端状态不丢.
 *
 * 文案在 src/locales/ (en.ts 是基准, zh.ts 必须有同样的键, 少一个 TypeScript 就报错).
 * 服务端组件用 lib/i18n-server.ts 的 getT(), 客户端组件用 components/layout/locale-provider.tsx 的 useT().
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
