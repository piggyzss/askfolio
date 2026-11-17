"use client";

/**
 * 弹出提示: 几秒后自动消失, 不占版面, 不挤动布局.
 * 用于 "需要让用户知道, 但不值得在页面上留一块位置" 的结果: 上传失败, 文件重复...
 *
 * 不做全局的 Toast 管理器: 现在只有上传一处用到, 组件自己持有状态就够了.
 * id 变化时 (同一条提示再出现一次) 重新显示, 重新计时.
 */

import { useEffect, useState } from "react";
import { IconButton } from "./icon-button";
import { CloseIcon } from "./icons";
import { useT } from "@/components/layout/locale-provider";

// 整块实色填充 (品牌紫 / 红) + on-fill 字: 白底的提示在页面角落很容易被忽略
const TONES = {
  info: "bg-brand",
  danger: "bg-danger",
};

export function Toast({
  id,
  message,
  tone = "info",
  duration = 5000,
}: {
  id?: number;
  message?: string;
  tone?: keyof typeof TONES;
  duration?: number;
}) {
  const t = useT().ui;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!message) return;
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), duration);
    return () => clearTimeout(timer);
  }, [id, message, duration]);

  if (!message || !visible) return null;
  return (
    // role="status" + aria-live: 屏幕阅读器会读出来, 但不打断用户
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-sm animate-rise items-start gap-3 rounded-2xl py-3 pr-2 pl-4 text-sm text-on-fill shadow-composer-focus md:inset-x-auto md:right-6 md:bottom-6 ${TONES[tone]}`}
    >
      <p className="min-w-0 flex-1 leading-relaxed">{message}</p>
      <IconButton
        label={t.dismiss}
        onClick={() => setVisible(false)}
        size="sm"
        tip={false}
        className="-my-1 text-on-fill/75 hover:bg-on-fill/15 hover:text-on-fill"
      >
        <CloseIcon className="size-3.5" />
      </IconButton>
    </div>
  );
}
