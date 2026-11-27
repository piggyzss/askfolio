"use client";

/**
 * 题型的入口: Learn 首页 "Your documents" 右边的齿轮, 点了去设置页的 Learn 段 (题型, 每轮题数).
 * 以前是这里弹窗选、按知识库各存一份; 2026-11-27 改成每个人一份, 设置统一放在设置页 (features/settings/components/learn-preferences.tsx).
 */

import { useRouter } from "next/navigation";
import { useT } from "@/components/layout/locale-provider";
import { IconButton } from "@/components/ui/icon-button";
import { SettingsIcon } from "@/components/ui/icons";
import { routes } from "@/lib/routes";

export function QuestionTypes() {
  const router = useRouter();
  const t = useT().learn.questionTypes;
  return (
    <IconButton label={t.title} onClick={() => router.push(routes.settingsLearn)} className="-mr-1.5">
      <SettingsIcon />
    </IconButton>
  );
}
