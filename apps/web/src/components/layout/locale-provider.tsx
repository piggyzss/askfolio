"use client";

/**
 * 客户端组件拿文案: 根布局把这次的语言 (字符串) 传进来, useT() 按它取对应的那份文案.
 * 只传语言, 不传整份文案: 文案里有函数, 函数不能从服务端传到客户端.
 */

import { createContext, useContext } from "react";
import type { Locale } from "@askfolio/core/i18n";
import { DICTIONARIES } from "@askfolio/core/locales";

const LocaleContext = createContext<Locale>("en");

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

export function useLocale() {
  return useContext(LocaleContext);
}

export function useT() {
  return DICTIONARIES[useContext(LocaleContext)];
}
