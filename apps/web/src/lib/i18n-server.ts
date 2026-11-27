import { LOCALE_SWITCH_ENABLED } from "@/lib/features";
import "server-only";
import { cookies, headers } from "next/headers";
import { DICTIONARIES } from "@askfolio/core/locales";
import { LOCALE_COOKIE, type Locale, pickLocale } from "@askfolio/core/i18n";

/** 这次请求用哪种语言 (服务端组件, Server Action, Route Handler 里调) */
export async function getLocale(): Promise<Locale> {
  const [c, h] = await Promise.all([cookies(), headers()]);
  // 线上先只支持英文 (lib/features.ts 的 LOCALE_SWITCH_ENABLED); 字典和切换逻辑都还在
  if (!LOCALE_SWITCH_ENABLED) return "en";
  return pickLocale(c.get(LOCALE_COOKIE)?.value, h.get("accept-language"));
}

/** 这次请求的文案 */
export async function getT() {
  return DICTIONARIES[await getLocale()];
}
