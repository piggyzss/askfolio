/**
 * 界面语言: 文案和网页共用 (@askfolio/core/locales), 跟着手机的系统语言 (首选中文就中文, 否则英文).
 */

import { type Locale } from "@askfolio/core/i18n";
import { DICTIONARIES, type Dictionary } from "@askfolio/core/locales";
import { getLocales } from "expo-localization";
import { createContext, type ReactNode, useContext } from "react";

function systemLocale(): Locale {
  return getLocales()[0]?.languageCode === "zh" ? "zh" : "en";
}

const LocaleContext = createContext<Locale>("en");

export function LocaleProvider({ children }: { children: ReactNode }) {
  return <LocaleContext.Provider value={systemLocale()}>{children}</LocaleContext.Provider>;
}

export const useLocale = () => useContext(LocaleContext);
export const useT = (): Dictionary => DICTIONARIES[useLocale()];
