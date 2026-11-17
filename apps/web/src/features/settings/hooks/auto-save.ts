"use client";

/**
 * 设置项 "改了就存": 没有保存按钮, 控件一变就提交, 旁边显示 Saving… / Saved / 错误.
 *
 * 先改本地状态 (界面立刻跟着变), 再交给 Server Action; 拖动滑块这种连续变化的,
 * 停下 400ms 后才提交一次, 不会每挪一格就请求一次.
 */

import { useEffect, useRef, useState, useTransition } from "react";

export type SaveStatus = "idle" | "saving" | "saved" | { error: string };

export function useAutoSave<T>(initial: T, save: (value: T) => Promise<string | null>, delay = 0) {
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [, startTransition] = useTransition();
  const timer = useRef<number>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function change(next: T) {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setStatus("saving");
      startTransition(async () => {
        const error = await save(next);
        setStatus(error ? { error } : "saved");
      });
    }, delay);
  }

  return { value, change, status };
}
