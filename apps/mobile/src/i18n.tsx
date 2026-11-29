/**
 * 界面语言: 文案和网页共用 (@askfolio/core/locales).
 * 默认跟着手机的系统语言 (首选中文就中文, 否则英文); 用户在「我的 → App language」里改过, 就记在本机, 以后都用它.
 */

import { isLocale, type Locale } from "@askfolio/core/i18n";
import { DICTIONARIES, type Dictionary } from "@askfolio/core/locales";
import { getLocales } from "expo-localization";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { loadSetting, saveSetting } from "@/auth/storage";
import { useFeatures } from "@/features/app-config/app-config";

/** 用户的选择: auto = 跟系统 */
export type LocaleChoice = Locale | "auto";

const KEY = "locale";

/** 界面语言切换 (中 / 英) 和回答语言设置: 先只上海外, 一律英文, 「我的」页也不显示这两项.
 *  开关在后端 (ASKFOLIO_ANSWER_LANGUAGE_CHOICE → GET /app/config 的 features.locale_switch), 网页看同一个;
 *  中文字典和切换的代码都留着, 后端打开就恢复 */
export const useLocaleSwitch = () => useFeatures().locale_switch;

function systemLocale(): Locale {
  return getLocales()[0]?.languageCode === "zh" ? "zh" : "en";
}

type Ctx = { locale: Locale; choice: LocaleChoice; choose: (choice: LocaleChoice) => void };

const LocaleContext = createContext<Ctx>({ locale: "en", choice: "auto", choose: () => {} });

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<LocaleChoice>("auto");
  useEffect(() => {
    loadSetting(KEY)
      .then((saved) => isLocale(saved ?? undefined) && setChoice(saved as Locale))
      .catch(() => null);
  }, []);
  function choose(next: LocaleChoice) {
    setChoice(next);
    saveSetting(KEY, next === "auto" ? null : next).catch(() => null);
  }
  const localeSwitch = useLocaleSwitch();
  const locale = !localeSwitch ? "en" : choice === "auto" ? systemLocale() : choice;
  return <LocaleContext.Provider value={{ locale, choice, choose }}>{children}</LocaleContext.Provider>;
}

export const useLocale = () => useContext(LocaleContext).locale;
export const useLocaleChoice = () => useContext(LocaleContext);
export const useT = (): Dictionary => DICTIONARIES[useLocale()];
