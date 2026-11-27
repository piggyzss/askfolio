"use client";

/**
 * 设置项 "改了就存": 没有保存按钮, 控件一变就提交, 旁边显示 Saving… / Saved / 错误.
 *
 * 先改本地状态 (界面立刻跟着变), 再交给 Server Action; 拖动滑块这种连续变化的,
 * 停下 400ms 后才提交一次, 不会每挪一格就请求一次.
 */

import { useEffect, useRef, useState, useTransition } from "react";
import { errorMessage } from "@askfolio/core/api";
import { useT } from "@/components/layout/locale-provider";
import type { ActionResult } from "@/lib/action-result";

export type SaveStatus = "idle" | "saving" | "saved" | { error: string };

export function useAutoSave<T>(initial: T, save: (value: T) => Promise<ActionResult>, delay = 0) {
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [, startTransition] = useTransition();
  const dict = useT();
  const timer = useRef<number>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function change(next: T) {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setStatus("saving");
      startTransition(async () => {
        const result = await save(next);
        setStatus(result.ok ? "saved" : { error: errorMessage(result.error, dict) });
      });
    }, delay);
  }

  return { value, change, status };
}
