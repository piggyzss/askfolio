"use client";

// 复制一段文字 (文档全文, 一条回答), 复制成功后 2 秒内显示对勾.
// subtle: 跟在回答气泡下面的小号版本 (灰色小字, 不像按钮), 不抢回答的风头
import { useState } from "react";
import { Button } from "./button";
import { CheckIcon, CopyIcon } from "./icons";

export function CopyButton({ text, subtle = false }: { text: string; subtle?: boolean }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (subtle) {
    return (
      <button
        type="button"
        onClick={copy}
        aria-live="polite"
        className="inline-flex items-center gap-1 rounded-full text-xs text-graphite transition hover:text-ink focus-ring"
      >
        {copied ? <CheckIcon className="size-3.5 text-ok" /> : <CopyIcon className="size-3.5" />}
        {copied ? "Copied" : "Copy"}
      </button>
    );
  }

  return (
    <Button variant="ghost" size="sm" onClick={copy} aria-live="polite">
      {copied ? <CheckIcon className="size-4 text-ok" /> : <CopyIcon />}
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}
