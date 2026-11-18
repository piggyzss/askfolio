"use client";

/**
 * 顶栏的语言切换: 一个语言图标, 悬停提示 "切换到中文" / "Switch to English" (提示用要切过去的那种语言写), 点了切过去.
 * 写 cookie (一年) 再 router.refresh(): 服务端按新语言重新渲染整页, 页面上的客户端状态 (输入框, 正在看的回答) 不丢.
 */

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { LanguageIcon } from "@/components/ui/icons";
import { LOCALE_COOKIE } from "@askfolio/core/i18n";
import { useLocale, useT } from "./locale-provider";

/** tone: 放在紫色顶栏上 (桌面 App) 时传 "inverse" */
export function LocaleToggle({ tone }: { tone?: React.ComponentProps<typeof IconButton>["tone"] }) {
  const locale = useLocale();
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const next = locale === "en" ? "zh" : "en";

  return (
    <IconButton
      label={t.common.header.switchLanguage}
      onClick={() => {
        document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        startTransition(() => router.refresh());
      }}
      tone={tone}
      className={pending ? "opacity-60" : ""}
    >
      <LanguageIcon />
    </IconButton>
  );
}
